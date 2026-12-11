import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { EnvConfig } from '../../../config/env.validation';
import {
  IIndexQueueAdapter,
  IndexDocumentJobPayload,
  OCR_QUEUE_NAME,
  QueueStats,
  RedisHealthStatus,
} from './index-queue.interface';

@Injectable()
export class BullMqIndexQueueAdapter implements IIndexQueueAdapter, OnModuleDestroy {
  private readonly logger = new Logger(BullMqIndexQueueAdapter.name);
  private readonly queue: Queue<IndexDocumentJobPayload>;
  private readonly healthRedis: Redis;
  private readonly maxAttempts: number;

  constructor(configService: ConfigService<EnvConfig, true>) {
    const redisHost = configService.get('REDIS_HOST', { infer: true });
    const redisPort = configService.get('REDIS_PORT', { infer: true });
    this.maxAttempts = configService.get('OCR_MAX_ATTEMPTS', { infer: true });

    this.queue = new Queue<IndexDocumentJobPayload>(OCR_QUEUE_NAME, {
      connection: {
        host: redisHost,
        port: redisPort,
        maxRetriesPerRequest: null,
      },
      defaultJobOptions: {
        attempts: this.maxAttempts,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });

    this.healthRedis = new Redis({
      host: redisHost,
      port: redisPort,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
    });
  }

  async enqueueDocument(payload: IndexDocumentJobPayload): Promise<string> {
    const job = await this.queue.add('index-document', payload, {
      jobId: `doc-${payload.documentoId}-v${payload.version}-${payload.colaId}`,
    });

    return job.id ?? payload.colaId;
  }

  async getQueueStats(): Promise<QueueStats> {
    const [counts, workers] = await Promise.all([
      this.queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
      this.queue.getWorkers().catch(() => []),
    ]);

    return {
      waiting: counts.waiting ?? 0,
      active: counts.active ?? 0,
      completed: counts.completed ?? 0,
      failed: counts.failed ?? 0,
      delayed: counts.delayed ?? 0,
      workerActive: workers.length > 0,
    };
  }

  async pingRedis(): Promise<RedisHealthStatus> {
    const start = Date.now();
    try {
      if (this.healthRedis.status === 'wait') {
        await this.healthRedis.connect();
      }
      const pong = await this.healthRedis.ping();
      return {
        up: pong === 'PONG',
        latencyMs: Date.now() - start,
      };
    } catch {
      return {
        up: false,
        latencyMs: Date.now() - start,
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.queue.close();
      this.healthRedis.disconnect();
      this.logger.log('Cola BullMQ ocr-indexacion cerrada correctamente');
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Error cerrando cola BullMQ: ${reason}`);
    }
  }
}
