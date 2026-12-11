import { extname } from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../config/env.validation';

export type AllowedExtension =
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'pptx'
  | 'jpg'
  | 'jpeg'
  | 'png'
  | 'tiff'
  | 'webp';

export interface ValidatedFileInfo {
  extension: AllowedExtension;
  mimeType: string;
  sizeBytes: number;
}

const CANONICAL_MIME_BY_EXT: Record<AllowedExtension, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  tiff: 'image/tiff',
  webp: 'image/webp',
};

const ALLOWED_EXTENSIONS_SET = new Set<string>(Object.keys(CANONICAL_MIME_BY_EXT));

function startsWithBytes(buffer: Buffer, signature: readonly number[]): boolean {
  if (buffer.length < signature.length) {
    return false;
  }
  for (let i = 0; i < signature.length; i += 1) {
    if (buffer[i] !== signature[i]) {
      return false;
    }
  }
  return true;
}

@Injectable()
export class FileSignatureValidator {
  private readonly maxFileSizeBytes: number;
  private readonly maxFileSizeMb: number;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.maxFileSizeMb = this.configService.get('MAX_FILE_SIZE_MB', { infer: true });
    this.maxFileSizeBytes = this.maxFileSizeMb * 1024 * 1024;
  }

  validate(file: Express.Multer.File): ValidatedFileInfo {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('El archivo recibido está vacío o es inválido');
    }

    if (file.buffer.length > this.maxFileSizeBytes) {
      throw new BadRequestException(
        `El archivo '${file.originalname}' excede el tamaño máximo permitido de ${this.maxFileSizeMb} MB`,
      );
    }

    const rawExt = extname(file.originalname).replace('.', '').toLowerCase();
    if (!ALLOWED_EXTENSIONS_SET.has(rawExt)) {
      throw new BadRequestException(
        `Extensión '.${rawExt || 'desconocida'}' no permitida para '${file.originalname}'. Formatos válidos: pdf, docx, xlsx, pptx, jpg, jpeg, png, tiff, webp`,
      );
    }

    const extension = rawExt as AllowedExtension;
    const buffer = file.buffer;

    const signatureValid = this.matchesMagicBytes(extension, buffer);
    if (!signatureValid) {
      throw new BadRequestException(
        `Firma binaria (magic bytes) inválida para '${file.originalname}': el contenido real no corresponde a un archivo '.${extension}' legítimo`,
      );
    }

    return {
      extension,
      mimeType: CANONICAL_MIME_BY_EXT[extension],
      sizeBytes: buffer.length,
    };
  }

  private matchesMagicBytes(extension: AllowedExtension, buffer: Buffer): boolean {
    switch (extension) {
      case 'pdf':
        // %PDF-
        return startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]);

      case 'png':
        // 89 50 4E 47 0D 0A 1A 0A
        return startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

      case 'jpg':
      case 'jpeg':
        // FF D8 FF
        return startsWithBytes(buffer, [0xff, 0xd8, 0xff]);

      case 'tiff':
        // Little-endian II*\0 or Big-endian MM\0*
        return (
          startsWithBytes(buffer, [0x49, 0x49, 0x2a, 0x00]) ||
          startsWithBytes(buffer, [0x4d, 0x4d, 0x00, 0x2a])
        );

      case 'webp':
        // RIFF....WEBP
        return (
          buffer.length >= 12 &&
          startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46]) &&
          buffer[8] === 0x57 &&
          buffer[9] === 0x45 &&
          buffer[10] === 0x42 &&
          buffer[11] === 0x50
        );

      case 'docx':
      case 'xlsx':
      case 'pptx':
        return this.matchesOoxmlContainer(extension, buffer);
    }
  }

  private matchesOoxmlContainer(
    extension: 'docx' | 'xlsx' | 'pptx',
    buffer: Buffer,
  ): boolean {
    const isZipHeader =
      startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
      startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
      startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08]);

    if (!isZipHeader) {
      return false;
    }

    // Verificar marcador OOXML interno esperado dentro del contenedor ZIP
    const hasContentTypes = buffer.includes(Buffer.from('[Content_Types].xml', 'ascii'));
    if (!hasContentTypes) {
      return false;
    }

    const expectedFolder: Record<'docx' | 'xlsx' | 'pptx', string> = {
      docx: 'word/',
      xlsx: 'xl/',
      pptx: 'ppt/',
    };

    return buffer.includes(Buffer.from(expectedFolder[extension], 'ascii'));
  }
}
