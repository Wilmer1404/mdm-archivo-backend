import { Module } from '@nestjs/common';
import { DocumentosController } from './documentos.controller';
import { DocumentosRepository } from './documentos.repository';
import { DocumentosService } from './documentos.service';

@Module({
  controllers: [DocumentosController],
  providers: [DocumentosRepository, DocumentosService],
  exports: [DocumentosService, DocumentosRepository],
})
export class DocumentosModule {}
