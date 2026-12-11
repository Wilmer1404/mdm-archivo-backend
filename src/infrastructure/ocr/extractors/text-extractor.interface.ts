import { MetodoExtraccion } from '@prisma/client';

export const TIKA_HTTP_CLIENT = Symbol('TIKA_HTTP_CLIENT');
export const TEXT_EXTRACTOR_STRATEGIES = Symbol('TEXT_EXTRACTOR_STRATEGIES');

export interface ExtractionResult {
  textoExtraido: string;
  metodoExtraccion: MetodoExtraccion;
  confianzaOcr: number | null;
  idiomaDetectado: string;
}

export interface ITextExtractorStrategy {
  supports(mimeType: string, extension: string): boolean;
  extract(buffer: Buffer, mimeType: string, filename: string): Promise<ExtractionResult>;
}

export interface TikaExtractParams {
  buffer: Buffer;
  contentType: string;
  headers?: Record<string, string>;
}

export interface TikaHealthStatus {
  up: boolean;
  version: string | null;
  latencyMs: number;
}

export interface ITikaHttpClient {
  extractText(params: TikaExtractParams): Promise<string>;
  ping(): Promise<TikaHealthStatus>;
}
