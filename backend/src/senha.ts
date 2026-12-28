import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const derivar = (senha: string, sal: Buffer) => new Promise<Buffer>((ok, falha) =>
  scrypt(senha, sal, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (erro, chave) => erro ? falha(erro) : ok(chave)));

export async function gerarHash(senha: string) {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${(await derivar(senha, sal)).toString('hex')}`;
}
export async function conferirSenha(senha: string, hash: string) {
  const [sal, chave] = hash.split(':').map(p => Buffer.from(p, 'hex'));
  return timingSafeEqual(await derivar(senha, sal), chave);
}
