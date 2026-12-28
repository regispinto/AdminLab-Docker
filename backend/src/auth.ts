import { CanActivate, Controller, ExecutionContext, Get, HttpException, Injectable, Post, Body, Res, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { Request, Response } from 'express';
import { DatabaseService } from './database.service';
import { conferirSenha, gerarHash } from './senha';

export const COOKIE = 'adminlab_session';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export const equals = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
export type Session = { id: string; nome: string; role: string; perfil: string; permissoes: string[] };
// O modo demonstração só existe quando DEMO_PASSWORD está definida.
export const modoDemo = () => Boolean(process.env.DEMO_PASSWORD);
const CONTAS_DEMO = ['admin@adminlab.com','operador@adminlab.com'];
const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60_000;
const HASH_FICTICIO = gerarHash(randomBytes(16).toString('hex'));
const publico = (s: Session) => ({ role: s.role, nome: s.nome, perfil: s.perfil, permissoes: s.permissoes, demo: modoDemo() });
export type AuthRequest = Request & { sessionUser: Session };
const cookieSettings = { httpOnly: true, sameSite: 'strict' as const, secure: process.env.COOKIE_SECURE === 'true', path: '/' };

@Injectable()
export class AuthService {
  private readonly falhas = new Map<string, { total: number; ate: number }>();
  constructor(private readonly db: DatabaseService) {}
  private registrarTentativa(chave: string) {
    const agora = Date.now();
    for (const [k, v] of this.falhas) if (v.ate <= agora) this.falhas.delete(k);
    const atual = this.falhas.get(chave) ?? { total: 0, ate: 0 };
    if (atual.total >= MAX_FALHAS) throw new HttpException('Muitas tentativas. Aguarde 15 minutos.', 429);
    // Conta antes de conferir a senha, para tentativas simultâneas não escaparem do limite.
    this.falhas.set(chave, { total: atual.total + 1, ate: agora + BLOQUEIO_MS });
  }
  async login(body: unknown, ip: string) {
    if (!body || typeof body !== 'object') throw new UnauthorizedException('Credenciais inválidas.');
    const { email: informado, senha } = body as Record<string, unknown>;
    if (typeof informado !== 'string' || typeof senha !== 'string' || informado.length > 254 || senha.length > 200) throw new UnauthorizedException('Credenciais inválidas.');
    const email = informado.trim().toLowerCase();
    const chave = ip + '|' + email;
    this.registrarTentativa(chave);
    const { rows } = await this.db.query<Session & { senha_hash: string | null }>(
      'SELECT u.id,u.nome,u.senha_hash,p.id AS role,p.nome AS perfil,p.permissoes FROM usuarios u JOIN perfis p ON p.id=u.perfil WHERE u.email=$1 AND u.status=$2', [email,'Ativo']);
    const user = rows[0];
    const demo = modoDemo() && CONTAS_DEMO.includes(email) && equals(senha, process.env.DEMO_PASSWORD!);
    // Sempre calcula um hash, para o tempo de resposta não revelar quais e-mails existem.
    const confere = await conferirSenha(senha, user?.senha_hash ?? await HASH_FICTICIO);
    if (!user || !(demo || (user.senha_hash && confere))) throw new UnauthorizedException('E-mail ou senha inválidos.');
    this.falhas.delete(chave);
    const token = randomBytes(32).toString('hex');
    await this.db.transaction(async db => {
      await db.query('DELETE FROM sessoes WHERE expira_em<=now()');
      await db.query('INSERT INTO sessoes(token_hash,usuario_id,expira_em) VALUES ($1,$2,$3)', [hash(token),user.id,new Date(Date.now()+86400000)]);
    });
    return { token, user };
  }
  async resolve(token: unknown): Promise<Session> {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new UnauthorizedException('Faça login para continuar.');
    const { rows } = await this.db.query<Session>(
      'SELECT u.id,u.nome,p.id AS role,p.nome AS perfil,p.permissoes FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id JOIN perfis p ON p.id=u.perfil WHERE s.token_hash=$1 AND s.expira_em>now() AND u.status=$2', [hash(token),'Ativo']);
    if (!rows[0]) throw new UnauthorizedException('Sessão expirada. Faça login novamente.');
    return rows[0];
  }
  async logout(token: string) { await this.db.query('DELETE FROM sessoes WHERE token_hash=$1', [hash(token)]); }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    req.sessionUser = await this.auth.resolve(req.cookies?.[COOKIE]);
    return true;
  }
}

@ApiTags('Autenticação')
@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Get('login') modo() { return {demo:modoDemo()}; }
  @ApiBody({schema:{type:'object',required:['email','senha'],properties:{email:{type:'string',example:'admin@adminlab.com'},senha:{type:'string',example:'demo123'}}}})
  @Post('login')
  async login(@Body() body: unknown, @Req() req: Request, @Res({passthrough:true}) response: Response) {
    const { token,user }=await this.auth.login(body,req.ip ?? '');
    response.status(200).cookie(COOKIE,token,{...cookieSettings,maxAge:86400000});
    return publico(user);
  }
  @ApiCookieAuth(COOKIE)
  @UseGuards(SessionGuard)
  @Get('me') me(@Req() req: AuthRequest) { return publico(req.sessionUser); }
  @ApiCookieAuth(COOKIE)
  @UseGuards(SessionGuard)
  @Post('logout')
  async logout(@Req() req: AuthRequest,@Res({passthrough:true}) response: Response) {
    await this.auth.logout(req.cookies[COOKIE]);
    response.status(200).clearCookie(COOKIE,cookieSettings);
    return {ok:true};
  }
}
