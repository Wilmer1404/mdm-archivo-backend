import { Module } from '@nestjs/common';
import { DepartamentosController } from './departamentos.controller';
import { DepartamentosRepository } from './departamentos.repository';
import { DepartamentosService } from './departamentos.service';

@Module({
  controllers: [DepartamentosController],
  providers: [DepartamentosRepository, DepartamentosService],
  exports: [DepartamentosService, DepartamentosRepository],
})
export class DepartamentosModule {}
