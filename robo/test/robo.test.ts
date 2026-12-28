import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { decidir, dentroDoHorario, type Conversa } from '../src/decisao.ts';
import { criarServidor } from '../src/servidor.ts';

const menu = JSON.parse(readFileSync(new URL('../menu.json', import.meta.url), 'utf8'));
const SEGUNDA_10H = new Date('2026-12-28T13:00:00Z');
const DOMINGO_10H = new Date('2026-12-27T13:00:00Z');

const AP101 = { codigo: 'AP-101', nome: 'Apartamento', preco: 420000, bairro: 'Centro' };
const buscar = async (codigo: string) => (codigo === 'AP-101' ? AP101 : null);
const d = (texto: string, conversa?: Conversa, agora = SEGUNDA_10H, busca: typeof buscar = buscar) => decidir(menu, texto, conversa, busca, agora);
const NOVA = { tentativas: 0 };
const ESPERANDO = { tentativas: 0, aguardandoCodigo: true };

test('decisões do menu', async () => {
  assert.match((await d('oi')).texto, /1\. Valor do imóvel/);
  assert.match((await d('4', NOVA)).texto, /segunda a sexta/);
  assert.match((await d('Qual o HORÁRIO?')).texto, /segunda a sexta/);
  for (const visita of ['Podemos agendar uma visita?', 'Qual horário posso visitar?', 'quero visitar o AP-101']) {
    const r = await d(visita);
    assert.match(r.texto, /agendar a visita/);
    assert.equal(r.transferir, true);
  }
  assert.equal((await d('quero fazer uma reclamação')).transferir, true);
  const primeira = await d('xyz', NOVA);
  assert.deepEqual([primeira.transferir, primeira.conversa.tentativas], [false, 1]);
  assert.equal((await d('xyz', { tentativas: 1 })).transferir, true);
  assert.equal((await d('99', NOVA)).transferir, false);
  assert.equal((await d('0', NOVA)).transferir, false);
  assert.equal((await d('menu', { tentativas: 1 })).conversa.tentativas, 0);
  assert.equal((await d('5', NOVA)).texto, menu.transferencia);
  assert.equal((await d('5', NOVA, DOMINGO_10H)).texto, menu.foraDoHorario);
  assert.ok((await d('2', NOVA, DOMINGO_10H)).texto.includes(menu.foraDoHorario));
});

test('consulta de imóvel', async () => {
  for (const pergunta of ['Qual o valor do produto?', 'Qual o endereço do imóvel?', '1', '3']) {
    const r = await d(pergunta, NOVA);
    assert.match(r.texto, /código do imóvel/);
    assert.deepEqual([r.transferir, r.conversa.aguardandoCodigo], [false, true]);
  }
  for (const [texto, conversa] of [['AP-101', undefined], ['ap101', NOVA], ['é o ap 101', ESPERANDO], ['qual o valor do AP 101?', undefined]] as const) {
    const r = await d(texto, conversa);
    assert.match(r.texto, /R\$\s420\.000,00\nBairro: Centro/);
    assert.equal(r.transferir, false);
  }
  const errado = await d('AP-999', ESPERANDO);
  assert.match(errado.texto, /AP-999/);
  assert.equal(errado.transferir, false);
  assert.equal((await d('AP-998', errado.conversa)).transferir, true);
  assert.equal((await d('no bairro Centro', ESPERANDO)).transferir, true);
  assert.match((await d('menu', ESPERANDO)).texto, /1\. Valor/);
  assert.match((await d('chego dia 20')).texto, /1\. Valor/);
  const fora = async () => { throw new Error('fora do ar'); };
  assert.equal((await d('AP-101', NOVA, SEGUNDA_10H, fora)).transferir, true);
});

test('limites do horário no fuso configurado', () => {
  const as = (iso: string) => dentroDoHorario(menu.horario, new Date(iso));
  assert.equal(as('2026-12-28T10:59:00Z'), false);
  assert.equal(as('2026-12-28T11:00:00Z'), true);
  assert.equal(as('2026-12-28T20:59:00Z'), true);
  assert.equal(as('2026-12-28T21:00:00Z'), false);
});

const abrir = (s: Server) => new Promise<string>(ok =>
  s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));

test('webhook: assinatura, consulta, transferência, conversa assumida e falha', async () => {
  const chamadas: { rota: string; corpo: any }[] = [];
  let falhar = false;
  const chatwoot = createServer(async (req, res) => {
    let corpo = '';
    for await (const p of req) corpo += p;
    assert.equal(req.headers.api_access_token, 'token');
    if (!falhar) chamadas.push({ rota: req.url!, corpo: JSON.parse(corpo) });
    res.writeHead(falhar ? 503 : 200).end('{}');
  });
  const adminlab = createServer((req, res) => {
    assert.equal(req.headers['x-robo-token'], 'token-adminlab');
    res.writeHead(req.url === '/api/robo/imoveis/AP-101' ? 200 : 404).end(JSON.stringify(AP101));
  });
  const adminlabUrl = await abrir(adminlab);
  const chatwootUrl = await abrir(chatwoot);
  const robo = criarServidor({ menu, chatwootUrl, chatwootUrlPublica: chatwootUrl, token: 'token', segredo: 'segredo', adminlabUrl, adminlabToken: 'token-adminlab' });
  const base = await abrir(robo);

  const enviar = async (evento: object, segredo = 'segredo', ts = Math.floor(Date.now() / 1000)) => {
    const body = JSON.stringify(evento);
    const assinatura = createHmac('sha256', segredo).update(`${ts}.${body}`).digest('hex');
    const r = await fetch(base + '/webhook', {
      method: 'POST', body,
      headers: { 'X-Chatwoot-Timestamp': String(ts), 'X-Chatwoot-Signature': 'sha256=' + assinatura },
    });
    return r.status;
  };
  const mensagem = (content: string | null, status = 'pending', message_type = 'incoming') =>
    ({ event: 'message_created', message_type, content, account: { id: 1 }, conversation: { id: 7, status } });
  const rotas = () => chamadas.splice(0).map(c => c.rota.split('/').pop());

  try {
    assert.equal(await enviar(mensagem('oi'), 'errado'), 401);
    assert.equal(await enviar(mensagem('oi'), 'segredo', 1000), 401);
    assert.equal((await fetch(base + '/webhook', { method: 'POST', body: '{}' })).status, 401);
    assert.deepEqual(rotas(), []);

    falhar = true;
    assert.equal(await enviar(mensagem('oi')), 500);
    falhar = false;
    assert.equal(await enviar(mensagem('oi')), 200);
    assert.match(chamadas[0].corpo.content, /assistente virtual/);
    assert.deepEqual(rotas(), ['messages']);

    await enviar(mensagem('resposta', 'pending', 'outgoing'));
    await enviar(mensagem('oi', 'open'));
    assert.deepEqual(rotas(), []);

    await enviar(mensagem('valor'));
    await enviar(mensagem('ap 101'));
    assert.match(chamadas[1].corpo.content, /420\.000,00/);
    assert.deepEqual(rotas(), ['messages', 'messages']);

    await enviar(mensagem(null));
    assert.deepEqual(rotas(), ['messages']);
    await enviar(mensagem('xyz'));
    assert.deepEqual(rotas(), ['toggle_status', 'messages']);
    await enviar(mensagem('alô'));
    assert.deepEqual(rotas(), []);

    await enviar({ event: 'conversation_resolved', id: 7, account: { id: 1 } });
    await enviar(mensagem('oi'));
    assert.match(chamadas[0].corpo.content, /assistente virtual/);
  } finally {
    robo.close();
    chatwoot.close();
    adminlab.close();
  }
});
