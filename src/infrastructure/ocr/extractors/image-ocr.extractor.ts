import { Inject, Injectable } from '@nestjs/common';
import { MetodoExtraccion } from '@prisma/client';
import {
  ExtractionResult,
  ITextExtractorStrategy,
  ITikaHttpClient,
  TIKA_HTTP_CLIENT,
} from './text-extractor.interface';
import { sanitizeExtractedText } from './text-sanitizer.util';

const IMAGE_EXTENSIONS = new Set<string>(['png', 'jpg', 'jpeg', 'tiff', 'webp']);
const IMAGE_MIME_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/tiff',
  'image/webp',
]);

@Injectable()
export class ImageOcrExtractor implements ITextExtractorStrategy {
  constructor(
    @Inject(TIKA_HTTP_CLIENT) private readonly tikaClient: ITikaHttpClient,
  ) {}

  supports(mimeType: string, extension: string): boolean {
    const ext = extension.toLowerCase().replace(/^\./, '');
    return IMAGE_EXTENSIONS.has(ext) || IMAGE_MIME_TYPES.has(mimeType.toLowerCase());
  }

  async extract(
    buffer: Buffer,
    mimeType: string,
    _filename: string,
  ): Promise<ExtractionResult> {
    const raw = await this.tikaClient.extractText({
      buffer,
      contentType: mimeType,
      headers: {
        'X-Tika-OCRLanguage': 'spa+eng',
      },
    });

    return {
      textoExtraido: sanitizeExtractedText(raw),
      metodoExtraccion: MetodoExtraccion.TESSERACT_OCR,
      confianzaOcr: null,
      idiomaDetectado: 'spa',
    };
  }
}
