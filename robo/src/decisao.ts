export type Opcao = { titulo: string; palavras: string[]; resposta?: string; transferir?: boolean; pedirCodigo?: boolean };
export type Imovel = { codigo: string; nome: string; preco: number; bairro: string };
export type Conversa = { tentativas: number; aguardandoCodigo?: boolean };
export type Menu = {
  saudacao: string;
  instrucao: string;
  rodape: string;
  naoEntendi: string;
  transferencia: string;
  foraDoHorario: string;
  maxTentativas: number;
  horario: { fuso: string; dias: number[]; inicio: string; fim: string };
  palavrasParaAtendente: string[];
  imovel: string;
  imovelNaoEncontrado: string;
  opcoes: Opcao[];
};
export type Decisao = { texto: string; transferir: boolean; conversa: Conversa };

const normalizar = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function contem(texto: string, palavras: string[]) {
  const doTexto = texto.split(' ');
  return palavras.some(p => doTexto.includes(normalizar(p)));
}

export function dentroDoHorario({ fuso, dias, inicio, fim }: Menu['horario'], agora: Date) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(agora).map(p => [p.type, p.value]));
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(partes.weekday);
  const hora = `${partes.hour}:${partes.minute}`;
  return dias.includes(dia) && hora >= inicio && hora < fim;
}

function extrairCodigo(mensagem: string, aceitarEspaco: boolean) {
  const m = mensagem.match(aceitarEspaco ? /\b([a-z]{2,5})[\s-]?(\d{1,6})\b/i : /\b([a-z]{2,5})-?(\d{1,6})\b/i);
  return m && `${m[1]}-${m[2]}`.toUpperCase();
}

const preencher = (modelo: string, valores: Record<string, string>) =>
  modelo.replace(/\{(\w+)\}/g, (_, chave) => valores[chave] ?? '');

// conversa undefined = primeiro contato.
export async function decidir(
  menu: Menu,
  mensagem: string,
  conversa: Conversa | undefined,
  buscarImovel: (codigo: string) => Promise<Imovel | null>,
  agora = new Date(),
): Promise<Decisao> {
  const lista = [...menu.opcoes.map((o, i) => `${i + 1}. ${o.titulo}`), '', menu.instrucao].join('\n');
  const responder = (texto: string, proxima: Conversa = { tentativas: 0 }): Decisao => ({ texto, transferir: false, conversa: proxima });
  const transferir = (resposta?: string): Decisao => ({
    texto: dentroDoHorario(menu.horario, agora)
      ? resposta ?? menu.transferencia
      : [resposta, menu.foraDoHorario].filter(Boolean).join('\n\n'),
    transferir: true,
    conversa: { tentativas: 0 },
  });
  const texto = normalizar(mensagem);
  const tentativas = (conversa?.tentativas ?? 0) + 1;

  if (contem(texto, menu.palavrasParaAtendente)) return transferir();

  const opcao = /^\d+$/.test(texto) ? menu.opcoes[Number(texto) - 1] : menu.opcoes.find(o => contem(texto, o.palavras));
  if (opcao?.transferir) return transferir(opcao.resposta);

  const esperandoCodigo = Boolean(conversa?.aguardandoCodigo || opcao?.pedirCodigo);
  const codigo = extrairCodigo(mensagem, esperandoCodigo);
  if (codigo) {
    let imovel: Imovel | null;
    try {
      imovel = await buscarImovel(codigo);
    } catch (erro) {
      console.error('Consulta de imóvel falhou:', erro);
      return transferir();
    }
    if (imovel) {
      const preco = imovel.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      return responder(preencher(menu.imovel, { ...imovel, preco }));
    }
    if (esperandoCodigo) {
      if (tentativas >= menu.maxTentativas) return transferir();
      return responder(preencher(menu.imovelNaoEncontrado, { codigo }), { tentativas, aguardandoCodigo: true });
    }
  }

  if (opcao?.pedirCodigo) return responder(opcao.resposta!, { tentativas: 0, aguardandoCodigo: true });
  if (opcao) return responder(`${opcao.resposta}\n\n${menu.rodape}`);
  if (!conversa || texto === 'menu') return responder(`${menu.saudacao}\n\n${lista}`);
  // Em vez do código veio um bairro, link ou descrição: a equipe encontra o imóvel.
  if (conversa.aguardandoCodigo || tentativas >= menu.maxTentativas) return transferir();
  return responder(`${menu.naoEntendi}\n\n${lista}`, { tentativas });
}
