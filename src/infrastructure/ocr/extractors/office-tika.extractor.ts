import { Inject, Injectable } from '@nestjs/common';
import { MetodoExtraccion } from '@prisma/client';
import {
  ExtractionResult,
  ITextExtractorStrategy,
  ITikaHttpClient,
  TIKA_HTTP_CLIENT,
} from './text-extractor.interface';
import { sanitizeExtractedText } from './text-sanitizer.util';

const OFFICE_EXTENSIONS = new Set<string>(['docx', 'xlsx', 'pptx']);
const OFFICE_MIME_TYPES = new Set<string>([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

@Injectable()
export class OfficeTikaExtractor implements ITextExtractorStrategy {
  constructor(
    @Inject(TIKA_HTTP_CLIENT) private readonly tikaClient: ITikaHttpClient,
  ) {}

  supports(mimeType: string, extension: string): boolean {
    const ext = extension.toLowerCase().replace(/^\./, '');
    return OFFICE_EXTENSIONS.has(ext) || OFFICE_MIME_TYPES.has(mimeType.toLowerCase());
  }

  async extract(
    buffer: Buffer,
    mimeType: string,
    _filename: string,
  ): Promise<ExtractionResult> {
    const raw = await this.tikaClient.extractText({
      buffer,
      contentType: mimeType,
    });

    return {
      textoExtraido: sanitizeExtractedText(raw),
      metodoExtraccion: MetodoExtraccion.TIKA_NATIVO,
      confianzaOcr: null,
      idiomaDetectado: 'spa',
    };
  }
}
