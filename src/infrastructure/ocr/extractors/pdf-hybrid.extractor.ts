import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetodoExtraccion } from '@prisma/client';
import { EnvConfig } from '../../../config/env.validation';
import {
  ExtractionResult,
  ITextExtractorStrategy,
  ITikaHttpClient,
  TIKA_HTTP_CLIENT,
} from './text-extractor.interface';
import { sanitizeExtractedText } from './text-sanitizer.util';

@Injectable()
export class PdfHybridExtractor implements ITextExtractorStrategy {
  private readonly minNativeChars: number;

  constructor(
    @Inject(TIKA_HTTP_CLIENT) private readonly tikaClient: ITikaHttpClient,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.minNativeChars = configService.get('OCR_PDF_MIN_NATIVE_CHARS', { infer: true });
  }

  supports(mimeType: string, extension: string): boolean {
    const ext = extension.toLowerCase().replace(/^\./, '');
    return ext === 'pdf' || mimeType.toLowerCase() === 'application/pdf';
  }

  async extract(
    buffer: Buffer,
    _mimeType: string,
    _filename: string,
  ): Promise<ExtractionResult> {
    // 1. Extracción nativa rápida sin activar OCR
    const nativeRaw = await this.tikaClient.extractText({
      buffer,
      contentType: 'application/pdf',
      headers: {
        'X-Tika-PDFocrStrategy': 'no_ocr',
      },
    });
    const nativeText = sanitizeExtractedText(nativeRaw);

    if (nativeText.length >= this.minNativeChars) {
      return {
        textoExtraido: nativeText,
        metodoExtraccion: MetodoExtraccion.TIKA_NATIVO,
        confianzaOcr: null,
        idiomaDetectado: 'spa',
      };
    }

    // 2. Fallback OCR (PDF escaneado o híbrido con poco texto nativo)
    const ocrRaw = await this.tikaClient.extractText({
      buffer,
      contentType: 'application/pdf',
      headers: {
        'X-Tika-PDFocrStrategy': 'ocr_and_text_extraction',
        'X-Tika-OCRLanguage': 'spa+eng',
      },
    });
    const ocrText = sanitizeExtractedText(ocrRaw);
    const textoFinal = ocrText.length >= nativeText.length ? ocrText : nativeText;

    const metodoExtraccion =
      nativeText.length > 0 ? MetodoExtraccion.HIBRIDO : MetodoExtraccion.TESSERACT_OCR;

    return {
      textoExtraido: textoFinal,
      metodoExtraccion,
      confianzaOcr: null,
      idiomaDetectado: 'spa',
    };
  }
}
