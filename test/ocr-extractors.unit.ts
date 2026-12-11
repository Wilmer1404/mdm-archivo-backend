import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { MetodoExtraccion } from '@prisma/client';
import { EnvConfig } from '../src/config/env.validation';
import { ImageOcrExtractor } from '../src/infrastructure/ocr/extractors/image-ocr.extractor';
import { OfficeTikaExtractor } from '../src/infrastructure/ocr/extractors/office-tika.extractor';
import { PdfHybridExtractor } from '../src/infrastructure/ocr/extractors/pdf-hybrid.extractor';
import { TextExtractorFactory } from '../src/infrastructure/ocr/extractors/text-extractor.factory';
import {
  ITikaHttpClient,
  TikaExtractParams,
  TikaHealthStatus,
} from '../src/infrastructure/ocr/extractors/text-extractor.interface';

class MockTikaClient implements ITikaHttpClient {
  readonly calls: TikaExtractParams[] = [];

  constructor(private readonly responder: (params: TikaExtractParams) => string) {}

  async extractText(params: TikaExtractParams): Promise<string> {
    this.calls.push(params);
    return this.responder(params);
  }

  async ping(): Promise<TikaHealthStatus> {
    return { up: true, version: 'Apache Tika Mock', latencyMs: 1 };
  }
}

function createMockConfigService(minNativeChars: number = 30): ConfigService<EnvConfig, true> {
  return {
    get: (key: keyof EnvConfig): unknown => {
      if (key === 'OCR_PDF_MIN_NATIVE_CHARS') {
        return minNativeChars;
      }
      return undefined;
    },
  } as ConfigService<EnvConfig, true>;
}

describe('Estrategias SOLID de extracción OCR y TextExtractorFactory', () => {
  it('OfficeTikaExtractor: extrae DOCX/XLSX/PPTX, limpia bytes nulos y devuelve TIKA_NATIVO', async () => {
    const tika = new MockTikaClient(
      () => '  Informe\u0000 Técnico   \r\n\r\n\r\n  Municipalidad de Marcona  ',
    );
    const extractor = new OfficeTikaExtractor(tika);

    assert.equal(
      extractor.supports(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'docx',
      ),
      true,
    );
    assert.equal(extractor.supports('application/pdf', 'pdf'), false);

    const res = await extractor.extract(
      Buffer.from('dummy'),
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'informe.docx',
    );

    assert.equal(res.metodoExtraccion, MetodoExtraccion.TIKA_NATIVO);
    assert.equal(res.textoExtraido, 'Informe Técnico\n\nMunicipalidad de Marcona');
    assert.equal(res.idiomaDetectado, 'spa');
    assert.equal(tika.calls.length, 1);
  });

  it('OfficeTikaExtractor (LSP): documento sin texto devuelve "" sin lanzar excepción', async () => {
    const tika = new MockTikaClient(() => '   \u0000\n\t  ');
    const extractor = new OfficeTikaExtractor(tika);

    const res = await extractor.extract(
      Buffer.from('dummy'),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'vacio.xlsx',
    );

    assert.equal(res.textoExtraido, '');
    assert.equal(res.metodoExtraccion, MetodoExtraccion.TIKA_NATIVO);
  });

  it('PdfHybridExtractor: PDF nativo (>=30 chars) evita OCR y retorna TIKA_NATIVO en 1 llamada', async () => {
    const tika = new MockTikaClient(
      () => 'Resolución de Alcaldía N° 015-2026-MDM — Licencia de Funcionamiento Mercado Central',
    );
    const extractor = new PdfHybridExtractor(tika, createMockConfigService(30));

    const res = await extractor.extract(Buffer.from('%PDF-1.4'), 'application/pdf', 'res.pdf');

    assert.equal(res.metodoExtraccion, MetodoExtraccion.TIKA_NATIVO);
    assert.equal(tika.calls.length, 1);
    assert.equal(tika.calls[0].headers?.['X-Tika-PDFocrStrategy'], 'no_ocr');
  });

  it('PdfHybridExtractor: PDF escaneado (0 chars nativos) ejecuta fallback OCR spa+eng -> TESSERACT_OCR', async () => {
    const tika = new MockTikaClient((params) => {
      if (params.headers?.['X-Tika-PDFocrStrategy'] === 'no_ocr') {
        return '';
      }
      return 'ACTA DE SESIÓN DE CONCEJO MUNICIPAL DE MARCONA 2026';
    });
    const extractor = new PdfHybridExtractor(tika, createMockConfigService(30));

    const res = await extractor.extract(Buffer.from('%PDF-1.4'), 'application/pdf', 'scan.pdf');

    assert.equal(res.metodoExtraccion, MetodoExtraccion.TESSERACT_OCR);
    assert.equal(res.textoExtraido, 'ACTA DE SESIÓN DE CONCEJO MUNICIPAL DE MARCONA 2026');
    assert.equal(tika.calls.length, 2);
    assert.equal(tika.calls[1].headers?.['X-Tika-PDFocrStrategy'], 'ocr_and_text_extraction');
    assert.equal(tika.calls[1].headers?.['X-Tika-OCRLanguage'], 'spa+eng');
  });

  it('PdfHybridExtractor: PDF mixto (<30 chars nativos + OCR) retorna HIBRIDO', async () => {
    const tika = new MockTikaClient((params) => {
      if (params.headers?.['X-Tika-PDFocrStrategy'] === 'no_ocr') {
        return 'Página 1';
      }
      return 'Página 1 - Resolución Gerencial de Desarrollo Urbano Marcona';
    });
    const extractor = new PdfHybridExtractor(tika, createMockConfigService(30));

    const res = await extractor.extract(Buffer.from('%PDF-1.4'), 'application/pdf', 'mixto.pdf');

    assert.equal(res.metodoExtraccion, MetodoExtraccion.HIBRIDO);
    assert.equal(res.textoExtraido, 'Página 1 - Resolución Gerencial de Desarrollo Urbano Marcona');
  });

  it('PdfHybridExtractor (LSP): PDF completamente en blanco devuelve "" sin lanzar excepción', async () => {
    const tika = new MockTikaClient(() => '');
    const extractor = new PdfHybridExtractor(tika, createMockConfigService(30));

    const res = await extractor.extract(Buffer.from('%PDF-1.4'), 'application/pdf', 'blanco.pdf');

    assert.equal(res.textoExtraido, '');
    assert.equal(res.metodoExtraccion, MetodoExtraccion.TESSERACT_OCR);
  });

  it('ImageOcrExtractor: extrae texto de PNG/JPG/TIFF/WEBP con spa+eng y cumple LSP en blanco', async () => {
    const tika = new MockTikaClient(() => 'ACTA MARCONA 2026');
    const extractor = new ImageOcrExtractor(tika);

    assert.equal(extractor.supports('image/png', 'png'), true);
    assert.equal(extractor.supports('image/jpeg', 'jpg'), true);
    assert.equal(extractor.supports('image/webp', 'webp'), true);
    assert.equal(extractor.supports('application/pdf', 'pdf'), false);

    const res = await extractor.extract(Buffer.from('png'), 'image/png', 'acta.png');
    assert.equal(res.metodoExtraccion, MetodoExtraccion.TESSERACT_OCR);
    assert.equal(res.textoExtraido, 'ACTA MARCONA 2026');
    assert.equal(tika.calls[0].headers?.['X-Tika-OCRLanguage'], 'spa+eng');

    const blankTika = new MockTikaClient(() => '');
    const blankExtractor = new ImageOcrExtractor(blankTika);
    const blankRes = await blankExtractor.extract(Buffer.from('png'), 'image/png', 'blank.png');
    assert.equal(blankRes.textoExtraido, '');
  });

  it('TextExtractorFactory: resuelve estrategia correcta según formato y rechaza no soportados', () => {
    const tika = new MockTikaClient(() => '');
    const office = new OfficeTikaExtractor(tika);
    const pdf = new PdfHybridExtractor(tika, createMockConfigService(30));
    const image = new ImageOcrExtractor(tika);
    const factory = new TextExtractorFactory([office, pdf, image]);

    assert.equal(factory.resolve('application/pdf', 'pdf'), pdf);
    assert.equal(
      factory.resolve(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'docx',
      ),
      office,
    );
    assert.equal(factory.resolve('image/png', 'png'), image);

    assert.throws(
      () => factory.resolve('application/octet-stream', 'exe'),
      /No existe estrategia de extracción registrada/,
    );
  });
});
