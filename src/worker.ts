import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerAppModule } from './worker.module';

async function bootstrapWorker(): Promise<void> {
  process.env.OCR_WORKER_STANDALONE = 'true';
  const logger = new Logger('OcrWorkerBootstrap');

  const appContext = await NestFactory.createApplicationContext(WorkerAppModule);
  appContext.enableShutdownHooks();

  logger.log('Worker OCR standalone de MDM Archivo Digital en ejecución...');

  const shutdown = async (signal: string): Promise<void> => {
    logger.log(`Señal ${signal} recibida, cerrando worker OCR...`);
    await appContext.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrapWorker();
