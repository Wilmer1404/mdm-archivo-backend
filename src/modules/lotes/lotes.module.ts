import { Module } from '@nestjs/common';
import { LotesController } from './lotes.controller';
import { LotesRepository } from './lotes.repository';
import { LotesService } from './lotes.service';

@Module({
  controllers: [LotesController],
  providers: [LotesRepository, LotesService],
  exports: [LotesService, LotesRepository],
})
export class LotesModule {}
