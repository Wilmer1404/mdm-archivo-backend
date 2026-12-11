import { Module } from '@nestjs/common';
import { OcrController } from './ocr.controller';
import { OcrRepository } from './ocr.repository';
import { OcrService } from './ocr.service';

@Module({
  controllers: [OcrController],
  providers: [OcrRepository, OcrService],
  exports: [OcrService],
})
export class OcrModule {}
