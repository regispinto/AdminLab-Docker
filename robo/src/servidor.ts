import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import { decidir, type Conversa, type Imovel, type Menu } from './decisao.ts';

export type Config = { menu: Menu; chatwootUrl: string; chatwootUrlPublica: string; token: string; segredo: string; adminlabUrl: string; adminlabToken: string };
type Estado = Conversa & { transferidoEm?: number };

const LIMITE_CORPO = 1024 * 1024;
const VALIDADE_ASSINATURA_S = 300;
const CARENCIA_TRANSFERENCIA_MS = 10_000;
// Até três chamadas por mensagem; o Chatwoot desiste do webhook em 5 s.
const LIMITE_CHAMADA_MS = 1500;

async function lerCorpo(req: IncomingMessage) {
  const partes: Buffer[] = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > LIMITE_CORPO) return null;
    partes.push(parte);
  }
  return Buffer.concat(partes).toString('utf8');
}

function assinaturaValida(req: IncomingMessage, corpo: string, segredo: string) {
  const ts = String(req.headers['x-chatwoot-timestamp'] ?? '');
  if (!(Math.abs(Date.now() / 1000 - Number(ts)) <= VALIDADE_ASSINATURA_S)) return false;
  const recebida = Buffer.from(String(req.headers['x-chatwoot-signature'] ?? ''));
  const esperada = Buffer.from('sha256=' + createHmac('sha256', segredo).update(`${ts}.${corpo}`).digest('hex'));
  return recebida.length === esperada.length && timingSafeEqual(recebida, esperada);
}

const paginaDeTeste = (url: string) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Teste do atendimento</title>
<style>body{font:16px system-ui;max-width:36rem;margin:4rem auto;padding:0 1rem}</style></head>
<body><h1>Teste do atendimento</h1>
<p>Clique no balão no canto inferior direito e escreva como se fosse um cliente.</p>
<p>Para responder como atendente, abra o <a href="${url}" target="_blank">Chatwoot</a>.</p>
<script src="${url}/packs/js/sdk.js"></script>
<script>window.chatwootSettings={locale:'pt_BR'};window.chatwootSDK.run({websiteToken:'adminlab-teste',baseUrl:'${url}'})</script>
</body></html>`;

export function criarServidor({ menu, chatwootUrl, chatwootUrlPublica, token, segredo, adminlabUrl, adminlabToken }: Config) {
  // Em memória: se o robô reiniciar, o cliente apenas recebe o menu de novo.
  const estados = new Map<string, Estado>();

  async function chamar(conta: number, conversa: number, rota: string, corpo: object) {
    const r = await fetch(`${chatwootUrl}/api/v1/accounts/${conta}/conversations/${conversa}/${rota}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', api_access_token: token },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(LIMITE_CHAMADA_MS),
    });
    if (!r.ok) throw new Error(`Chatwoot respondeu ${r.status} em ${rota}`);
  }

  async function buscarImovel(codigo: string): Promise<Imovel | null> {
    const r = await fetch(`${adminlabUrl}/api/robo/imoveis/${codigo}`, {
      headers: { 'x-robo-token': adminlabToken },
      signal: AbortSignal.timeout(LIMITE_CHAMADA_MS),
    });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`AdminLab respondeu ${r.status}`);
    return r.json() as Promise<Imovel>;
  }

  async function tratar(evento: any) {
    if (evento.event === 'conversation_resolved') {
      estados.delete(`${evento.account.id}/${evento.id}`);
      return;
    }
    if (evento.event !== 'message_created' || evento.message_type !== 'incoming') return;
    if (evento.conversation.status !== 'pending') return;

    const conta = evento.account.id;
    const conversa = evento.conversation.id;
    const chave = `${conta}/${conversa}`;
    const anterior = estados.get(chave);
    // O status vem de quando a mensagem foi criada; mensagens em sequência
    // podem chegar como "pending" logo depois da transferência.
    if (anterior?.transferidoEm && Date.now() - anterior.transferidoEm < CARENCIA_TRANSFERENCIA_MS) return;

    const decisao = await decidir(menu, evento.content ?? '', anterior?.transferidoEm ? undefined : anterior, buscarImovel);
    estados.set(chave, { ...decisao.conversa, transferidoEm: decisao.transferir ? Date.now() : undefined });
    try {
      // Abre antes de avisar: se o aviso falhar, a equipe já vê a conversa.
      if (decisao.transferir) await chamar(conta, conversa, 'toggle_status', { status: 'open' });
      await chamar(conta, conversa, 'messages', { content: decisao.texto, message_type: 'outgoing' });
    } catch (erro) {
      if (anterior) estados.set(chave, anterior);
      else estados.delete(chave);
      throw erro;
    }
  }

  return createServer(async (req, res) => {
    const responder = (status: number, corpo = '', tipo = 'text/plain') =>
      res.writeHead(status, { 'Content-Type': `${tipo}; charset=utf-8` }).end(corpo);
    try {
      if (req.method === 'GET' && req.url === '/health') return responder(200, 'ok');
      if (req.method === 'GET' && req.url === '/') return responder(200, paginaDeTeste(chatwootUrlPublica), 'text/html');
      if (req.method !== 'POST' || req.url !== '/webhook') return responder(404);

      const corpo = await lerCorpo(req);
      if (corpo === null) return responder(413);
      if (!assinaturaValida(req, corpo, segredo)) return responder(401);
      await tratar(JSON.parse(corpo));
      responder(200);
    } catch (erro) {
      console.error(erro);
      // Com 500 o Chatwoot tenta de novo e, persistindo, passa a conversa à equipe.
      responder(500);
    }
  });
}
