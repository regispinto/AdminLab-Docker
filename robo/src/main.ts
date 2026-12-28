import { readFileSync } from 'node:fs';
import { criarServidor } from './servidor.ts';

function obrigatoria(nome: string) {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Defina ${nome}.`);
  return valor;
}

const servidor = criarServidor({
  menu: JSON.parse(readFileSync('menu.json', 'utf8')),
  chatwootUrl: obrigatoria('CHATWOOT_URL'),
  chatwootUrlPublica: obrigatoria('CHATWOOT_URL_PUBLICA'),
  token: obrigatoria('ROBO_TOKEN'),
  segredo: obrigatoria('ROBO_SEGREDO'),
  adminlabUrl: obrigatoria('ADMINLAB_URL'),
  adminlabToken: obrigatoria('ADMINLAB_ROBO_TOKEN'),
});
servidor.listen(3000, '0.0.0.0', () => console.log('Robô ouvindo na porta 3000'));
process.on('SIGTERM', () => servidor.close(() => process.exit(0)));
