import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../config/env.validation';
import {
  GetPresignedUrlParams,
  IStorageAdapter,
  PutObjectParams,
} from './storage.interface';

@Injectable()
export class MinioStorageAdapter implements IStorageAdapter {
  private readonly internalClient: S3Client;
  private readonly presignClient: S3Client;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    const endpointHost = this.configService.get('MINIO_ENDPOINT', { infer: true });
    const endpointPort = this.configService.get('MINIO_PORT', { infer: true });
    const useSsl = this.configService.get('MINIO_USE_SSL', { infer: true });
    const accessKeyId = this.configService.get('MINIO_ROOT_USER', { infer: true });
    const secretAccessKey = this.configService.get('MINIO_ROOT_PASSWORD', { infer: true });
    const publicUrl = this.configService.get('MINIO_PUBLIC_URL', { infer: true }).replace(/\/+$/, '');

    const protocol = useSsl ? 'https' : 'http';
    const internalEndpoint = `${protocol}://${endpointHost}:${endpointPort}`;

    const baseConfig = {
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    };

    this.internalClient = new S3Client({
      ...baseConfig,
      endpoint: internalEndpoint,
    });

    this.presignClient =
      publicUrl === internalEndpoint
        ? this.internalClient
        : new S3Client({
            ...baseConfig,
            endpoint: publicUrl,
          });
  }

  async putObject(params: PutObjectParams): Promise<void> {
    const command = new PutObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
      ...(params.contentLength !== undefined ? { ContentLength: params.contentLength } : {}),
    });

    await this.internalClient.send(command);
  }

  async getObjectBuffer(bucket: string, key: string): Promise<Buffer> {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    const response = await this.internalClient.send(command);
    if (!response.Body) {
      throw new Error(`El objeto '${bucket}/${key}' en MinIO no devolvió contenido`);
    }

    const byteArray = await response.Body.transformToByteArray();
    return Buffer.from(byteArray);
  }

  async getPresignedUrl(params: GetPresignedUrlParams): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ...(params.contentDisposition
        ? { ResponseContentDisposition: params.contentDisposition }
        : {}),
      ...(params.contentType ? { ResponseContentType: params.contentType } : {}),
    });

    return getSignedUrl(this.presignClient, command, {
      expiresIn: params.expiresInSeconds,
    });
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    await this.internalClient.send(command);
  }

  async objectExists(bucket: string, key: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      });
      await this.internalClient.send(command);
      return true;
    } catch {
      return false;
    }
  }
}
