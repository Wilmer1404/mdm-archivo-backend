import { Global, Module } from '@nestjs/common';
import { ImageOcrExtractor } from './extractors/image-ocr.extractor';
import { OfficeTikaExtractor } from './extractors/office-tika.extractor';
import { PdfHybridExtractor } from './extractors/pdf-hybrid.extractor';
import { TextExtractorFactory } from './extractors/text-extractor.factory';
import {
  ITextExtractorStrategy,
  TEXT_EXTRACTOR_STRATEGIES,
  TIKA_HTTP_CLIENT,
} from './extractors/text-extractor.interface';
import { TikaHttpClient } from './extractors/tika-http.client';
import { BullMqIndexQueueAdapter } from './queue/bullmq-index-queue.adapter';
import { INDEX_QUEUE_ADAPTER } from './queue/index-queue.interface';
import { OcrWorkerProcessor } from './queue/ocr-worker.processor';

@Global()
@Module({
  providers: [
    {
      provide: TIKA_HTTP_CLIENT,
      useClass: TikaHttpClient,
    },
    OfficeTikaExtractor,
    PdfHybridExtractor,
    ImageOcrExtractor,
    {
      provide: TEXT_EXTRACTOR_STRATEGIES,
      useFactory: (
        office: OfficeTikaExtractor,
        pdf: PdfHybridExtractor,
        image: ImageOcrExtractor,
      ): readonly ITextExtractorStrategy[] => [office, pdf, image],
      inject: [OfficeTikaExtractor, PdfHybridExtractor, ImageOcrExtractor],
    },
    TextExtractorFactory,
    {
      provide: INDEX_QUEUE_ADAPTER,
      useClass: BullMqIndexQueueAdapter,
    },
    OcrWorkerProcessor,
  ],
  exports: [
    TIKA_HTTP_CLIENT,
    TextExtractorFactory,
    INDEX_QUEUE_ADAPTER,
    OcrWorkerProcessor,
  ],
})
export class OcrInfrastructureModule {}
