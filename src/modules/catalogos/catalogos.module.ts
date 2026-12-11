import { Module } from '@nestjs/common';
import {
  AdministradosController,
  EtiquetasController,
  TiposDocumentoController,
} from './catalogos.controller';
import { CatalogosRepository } from './catalogos.repository';
import { CatalogosService } from './catalogos.service';

@Module({
  controllers: [AdministradosController, TiposDocumentoController, EtiquetasController],
  providers: [CatalogosRepository, CatalogosService],
  exports: [CatalogosService, CatalogosRepository],
})
export class CatalogosModule {}
