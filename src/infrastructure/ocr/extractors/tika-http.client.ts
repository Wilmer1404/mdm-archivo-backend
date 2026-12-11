import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../config/env.validation';
import {
  ITikaHttpClient,
  TikaExtractParams,
  TikaHealthStatus,
} from './text-extractor.interface';

@Injectable()
export class TikaHttpClient implements ITikaHttpClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.baseUrl = this.configService.get('TIKA_URL', { infer: true }).replace(/\/+$/, '');
    this.timeoutMs = this.configService.get('TIKA_TIMEOUT_MS', { infer: true });
  }

  async extractText(params: TikaExtractParams): Promise<string> {
    const response = await fetch(`${this.baseUrl}/tika`, {
      method: 'PUT',
      headers: {
        Accept: 'text/plain; charset=UTF-8',
        'Content-Type': params.contentType,
        ...(params.headers ?? {}),
      },
      body: new Uint8Array(params.buffer),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (response.status === 204) {
      return '';
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `Apache Tika devolvió HTTP ${response.status} (${response.statusText}): ${errorBody.slice(0, 300)}`,
      );
    }

    return response.text();
  }

  async ping(): Promise<TikaHealthStatus> {
    const start = Date.now();
    try {
      const response = await fetch(`${this.baseUrl}/version`, {
        method: 'GET',
        signal: AbortSignal.timeout(3000),
      });
      const latencyMs = Date.now() - start;
      if (!response.ok) {
        return { up: false, version: null, latencyMs };
      }
      const version = (await response.text()).trim();
      return { up: true, version: version || null, latencyMs };
    } catch {
      return {
        up: false,
        version: null,
        latencyMs: Date.now() - start,
      };
    }
  }
}
