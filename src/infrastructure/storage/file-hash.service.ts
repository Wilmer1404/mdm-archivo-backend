import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';

@Injectable()
export class FileHashService {
  computeSha256(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }
}
