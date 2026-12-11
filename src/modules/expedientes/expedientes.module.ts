import { Module } from '@nestjs/common';
import { ExpedientesController } from './expedientes.controller';
import { ExpedientesRepository } from './expedientes.repository';
import { ExpedientesService } from './expedientes.service';

@Module({
  controllers: [ExpedientesController],
  providers: [ExpedientesRepository, ExpedientesService],
  exports: [ExpedientesService, ExpedientesRepository],
})
export class ExpedientesModule {}
