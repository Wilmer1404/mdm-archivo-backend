import { Module } from '@nestjs/common';
import { DerivacionesController } from './derivaciones.controller';
import { DerivacionesRepository } from './derivaciones.repository';
import { DerivacionesService } from './derivaciones.service';

@Module({
  controllers: [DerivacionesController],
  providers: [DerivacionesRepository, DerivacionesService],
  exports: [DerivacionesService, DerivacionesRepository],
})
export class DerivacionesModule {}
