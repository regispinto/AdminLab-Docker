import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configure } from './bootstrap';
async function main(){
  const app=await NestFactory.create(AppModule);
  configure(app);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT||3000),'0.0.0.0');
}
main().catch(error=>{console.error(error);process.exit(1)});
