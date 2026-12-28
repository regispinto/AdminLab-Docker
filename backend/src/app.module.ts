import { Module, Injectable, Controller, Get } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { AuthController,AuthService,SessionGuard } from './auth';
import { RecordsController,RecordsService } from './records';

@Controller('health')
class HealthController {
  constructor(private readonly db:DatabaseService) {}
  @Get() async health(){await this.db.query('SELECT 1');return {status:'ok',database:'PostgreSQL'};}
}
@Module({
  controllers:[HealthController,AuthController,RecordsController],
  providers:[DatabaseService,AuthService,SessionGuard,RecordsService],
})
export class AppModule {}
