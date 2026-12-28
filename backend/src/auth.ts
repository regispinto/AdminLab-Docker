import { CanActivate, Controller, ExecutionContext, Get, Injectable, Post, Body, Res, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { Request, Response } from 'express';
import { DatabaseService } from './database.service';

export const COOKIE = 'adminlab_session';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const equals = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
export type Session = { id: string; nome: string; role: 'admin' | 'operador'; permissoes: string[] };
export type AuthRequest = Request & { sessionUser: Session };
const cookieSettings = { httpOnly: true, sameSite: 'strict' as const, secure: process.env.COOKIE_SECURE === 'true', path: '/' };

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService) {}
  async login(body: unknown) {
    if (!body || typeof body !== 'object') throw new UnauthorizedException('Credenciais inválidas.');
    const { email, senha } = body as Record<string, unknown>;
    const allowed = ['admin@adminlab.com','operador@adminlab.com'];
    if (typeof email !== 'string' || !allowed.includes(email) || typeof senha !== 'string' || !equals(senha, process.env.DEMO_PASSWORD || 'demo123')) {
      throw new UnauthorizedException('Credenciais demonstrativas inválidas.');
    }
    const { rows } = await this.db.query<Session>(
      'SELECT u.id,u.nome,p.id AS role,p.permissoes FROM usuarios u JOIN perfis p ON p.id=u.perfil WHERE u.email=$1 AND u.status=$2', [email,'Ativo']);
    const user = rows[0];
    if (!user) throw new UnauthorizedException('Usuário indisponível.');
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
      'SELECT u.id,u.nome,p.id AS role,p.permissoes FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id JOIN perfis p ON p.id=u.perfil WHERE s.token_hash=$1 AND s.expira_em>now() AND u.status=$2', [hash(token),'Ativo']);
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
  @ApiBody({schema:{type:'object',required:['email','senha'],properties:{email:{type:'string',example:'admin@adminlab.com'},senha:{type:'string',example:'demo123'}}}})
  @Post('login')
  async login(@Body() body: unknown, @Res({passthrough:true}) response: Response) {
    const { token,user }=await this.auth.login(body);
    response.status(200).cookie(COOKIE,token,{...cookieSettings,maxAge:86400000});
    return {role:user.role,nome:user.nome};
  }
  @ApiCookieAuth(COOKIE)
  @UseGuards(SessionGuard)
  @Get('me') me(@Req() req: AuthRequest) { return {role:req.sessionUser.role,nome:req.sessionUser.nome}; }
  @ApiCookieAuth(COOKIE)
  @UseGuards(SessionGuard)
  @Post('logout')
  async logout(@Req() req: AuthRequest,@Res({passthrough:true}) response: Response) {
    await this.auth.logout(req.cookies[COOKIE]);
    response.status(200).clearCookie(COOKIE,cookieSettings);
    return {ok:true};
  }
}
