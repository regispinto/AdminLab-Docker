import { CanActivate, Controller, ExecutionContext, Get, Injectable, NotFoundException, Param, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Request } from 'express';
import { DatabaseService } from './database.service';
import { equals } from './auth';

@Injectable()
export class RoboGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const esperado = process.env.ADMINLAB_ROBO_TOKEN;
    const recebido = context.switchToHttp().getRequest<Request>().headers['x-robo-token'];
    if (!esperado || typeof recebido !== 'string' || !equals(recebido, esperado)) throw new UnauthorizedException('Token do robô inválido.');
    return true;
  }
}

@ApiExcludeController()
@Controller('robo')
@UseGuards(RoboGuard)
export class RoboController {
  constructor(private readonly db: DatabaseService) {}
  // O endereço fica de fora de propósito: só a equipe o informa, ao confirmar a visita.
  @Get('imoveis/:codigo') async imovel(@Param('codigo') codigo: string) {
    const r = (await this.db.query('SELECT codigo,nome,preco,bairro FROM imoveis WHERE codigo=$1 AND status=$2', [codigo.toUpperCase(), 'Ativo'])).rows[0];
    if (!r) throw new NotFoundException('Imóvel não encontrado.');
    return { ...r, preco: Number(r.preco) };
  }
}
