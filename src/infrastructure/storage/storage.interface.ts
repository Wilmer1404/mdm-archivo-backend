import { Readable } from 'node:stream';

export const STORAGE_ADAPTER = Symbol('STORAGE_ADAPTER');

export interface PutObjectParams {
  bucket: string;
  key: string;
  body: Buffer | Readable;
  contentType: string;
  contentLength?: number;
}

export interface GetPresignedUrlParams {
  bucket: string;
  key: string;
  expiresInSeconds: number;
  contentDisposition?: string;
  contentType?: string;
}

export interface IStorageAdapter {
  putObject(params: PutObjectParams): Promise<void>;
  getObjectBuffer(bucket: string, key: string): Promise<Buffer>;
  getPresignedUrl(params: GetPresignedUrlParams): Promise<string>;
  deleteObject(bucket: string, key: string): Promise<void>;
  objectExists(bucket: string, key: string): Promise<boolean>;
}
