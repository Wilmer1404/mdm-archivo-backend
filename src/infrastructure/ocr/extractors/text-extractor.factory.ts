import { Inject, Injectable } from '@nestjs/common';
import {
  ITextExtractorStrategy,
  TEXT_EXTRACTOR_STRATEGIES,
} from './text-extractor.interface';

@Injectable()
export class TextExtractorFactory {
  constructor(
    @Inject(TEXT_EXTRACTOR_STRATEGIES)
    private readonly strategies: readonly ITextExtractorStrategy[],
  ) {}

  resolve(mimeType: string, extension: string): ITextExtractorStrategy {
    const strategy = this.strategies.find((candidate) =>
      candidate.supports(mimeType, extension),
    );

    if (!strategy) {
      throw new Error(
        `No existe estrategia de extracción registrada para mimeType='${mimeType}', extension='${extension}'`,
      );
    }

    return strategy;
  }
}
