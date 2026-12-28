import { INestApplication, ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { modoDemo } from './auth';

@Catch()
class JsonErrors implements ExceptionFilter {
  catch(exception:unknown, host:ArgumentsHost) {
    const response=host.switchToHttp().getResponse();
    const status=exception instanceof HttpException?exception.getStatus():500;
    const data=exception instanceof HttpException?exception.getResponse():null;
    const message=typeof data==='string'?data:(data as {message?:string|string[]})?.message;
    if(status===500)console.error(exception);
    response.status(status).json({erro:status===500?'Falha no servidor. Tente novamente.':Array.isArray(message)?message.join('; '):message||'Requisição inválida.'});
  }
}
export function configure(app:INestApplication) {
  // Quantidade de proxies à frente da API; define o IP usado no limite de tentativas de login.
  app.getHttpAdapter().getInstance().set('trust proxy',Number(process.env.PROXIES||1));
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new JsonErrors());
  if(!modoDemo())return;
  const cfg=new DocumentBuilder().setTitle('AdminLab API').setDescription('API REST didática. Autentique-se pelo frontend; rotas de cadastro exigem cookie de sessão. O parâmetro entity aceita clientes, produtos, imoveis, usuarios ou perfis.').setVersion('1.0').addCookieAuth('adminlab_session').build();
  SwaggerModule.setup('docs',app,SwaggerModule.createDocument(app,cfg));
}
