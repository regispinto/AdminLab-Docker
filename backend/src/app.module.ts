import { Module, Injectable, Controller, Get } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { AuthController,AuthService,SessionGuard } from './auth';
import { RecordsController,RecordsService } from './records';
import { RoboController,RoboGuard } from './robo';

@Controller('health')
class HealthController {
  constructor(private readonly db:DatabaseService) {}
  @Get() async health(){await this.db.query('SELECT 1');return {status:'ok',database:'PostgreSQL'};}
}
@Module({
  controllers:[HealthController,AuthController,RoboController,RecordsController],
  providers:[DatabaseService,AuthService,SessionGuard,RoboGuard,RecordsService],
})
export class AppModule {}
