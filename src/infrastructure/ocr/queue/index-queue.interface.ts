export const INDEX_QUEUE_ADAPTER = Symbol('INDEX_QUEUE_ADAPTER');
export const OCR_QUEUE_NAME = 'ocr-indexacion';

export interface IndexDocumentJobPayload {
  documentoId: string;
  version: number;
  colaId: string;
}

export interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  workerActive: boolean;
}

export interface RedisHealthStatus {
  up: boolean;
  latencyMs: number;
}

export interface IIndexQueueAdapter {
  enqueueDocument(payload: IndexDocumentJobPayload): Promise<string>;
  getQueueStats(): Promise<QueueStats>;
  pingRedis(): Promise<RedisHealthStatus>;
}
