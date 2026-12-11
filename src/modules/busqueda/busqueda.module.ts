import { Module } from '@nestjs/common';
import { BusquedaController } from './busqueda.controller';
import { BusquedaRepository } from './busqueda.repository';
import { BusquedaService } from './busqueda.service';

@Module({
  controllers: [BusquedaController],
  providers: [BusquedaRepository, BusquedaService],
  exports: [BusquedaService],
})
export class BusquedaModule {}
