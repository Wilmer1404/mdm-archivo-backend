import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EstadoColaIndexacion, EstadoIndexacion } from '@prisma/client';
import { Job, Worker } from 'bullmq';
import { EnvConfig } from '../../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { IStorageAdapter, STORAGE_ADAPTER } from '../../storage/storage.interface';
import { TextExtractorFactory } from '../extractors/text-extractor.factory';
import { IndexDocumentJobPayload, OCR_QUEUE_NAME } from './index-queue.interface';

@Injectable()
export class OcrWorkerProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OcrWorkerProcessor.name);
  private worker: Worker<IndexDocumentJobPayload> | null = null;
  private readonly embedded: boolean;
  private readonly concurrency: number;
  private readonly maxAttempts: number;
  private readonly redisHost: string;
  private readonly redisPort: number;

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly prisma: PrismaService,
    @Inject(STORAGE_ADAPTER) private readonly storageAdapter: IStorageAdapter,
    private readonly textExtractorFactory: TextExtractorFactory,
  ) {
    this.embedded = this.configService.get('OCR_WORKER_EMBEDDED', { infer: true });
    this.concurrency = this.configService.get('OCR_WORKER_CONCURRENCY', { infer: true });
    this.maxAttempts = this.configService.get('OCR_MAX_ATTEMPTS', { infer: true });
    this.redisHost = this.configService.get('REDIS_HOST', { infer: true });
    this.redisPort = this.configService.get('REDIS_PORT', { infer: true });
  }

  onModuleInit(): void {
    const forceStandalone = process.env.OCR_WORKER_STANDALONE === 'true';
    if (!this.embedded && !forceStandalone) {
      this.logger.log(
        'OcrWorkerProcessor en modo solo-productor (OCR_WORKER_EMBEDDED=false). Use worker standalone.',
      );
      return;
    }

    this.worker = new Worker<IndexDocumentJobPayload>(
      OCR_QUEUE_NAME,
      async (job: Job<IndexDocumentJobPayload>): Promise<void> => {
        await this.processJob(job);
      },
      {
        connection: {
          host: this.redisHost,
          port: this.redisPort,
          maxRetriesPerRequest: null,
        },
        concurrency: this.concurrency,
      },
    );

    this.worker.on('failed', (job: Job<IndexDocumentJobPayload> | undefined, err: Error) => {
      this.logger.warn(
        `Job OCR fallido [${job?.id ?? 'desconocido'}]: ${err.message}`,
      );
    });

    this.worker.on('error', (err: Error) => {
      this.logger.error(`Error de conexión en OcrWorkerProcessor: ${err.message}`);
    });

    this.logger.log(
      `OcrWorkerProcessor iniciado en cola '${OCR_QUEUE_NAME}' (concurrencia=${this.concurrency}, modo=${forceStandalone ? 'standalone' : 'embebido'})`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
      this.logger.log('OcrWorkerProcessor detenido limpiamente');
    }
  }

  async processJob(job: Job<IndexDocumentJobPayload>): Promise<void> {
    const { documentoId, version, colaId } = job.data;
    const startTime = Date.now();

    const doc = await this.prisma.documento.findUnique({
      where: { id: documentoId },
      select: {
        id: true,
        bucketMinio: true,
        objetoKeyMinio: true,
        mimeType: true,
        extension: true,
        nombreOriginal: true,
        versionActual: true,
        deletedAt: true,
        expediente: {
          select: {
            deletedAt: true,
          },
        },
      },
    });

    if (
      !doc ||
      doc.deletedAt !== null ||
      doc.expediente.deletedAt !== null ||
      doc.versionActual !== version
    ) {
      await this.prisma.colaIndexacion.updateMany({
        where: { id: colaId },
        data: {
          estado: EstadoColaIndexacion.COMPLETADO,
          duracionMs: Date.now() - startTime,
          mensajeError: null,
        },
      });
      return;
    }

    await this.prisma.$transaction([
      this.prisma.documento.updateMany({
        where: {
          id: documentoId,
          versionActual: version,
          deletedAt: null,
        },
        data: {
          estadoIndexacion: EstadoIndexacion.PROCESANDO,
        },
      }),
      this.prisma.colaIndexacion.updateMany({
        where: { id: colaId },
        data: {
          estado: EstadoColaIndexacion.PROCESANDO,
          intentos: { increment: 1 },
          mensajeError: null,
        },
      }),
    ]);

    try {
      const buffer = await this.storageAdapter.getObjectBuffer(
        doc.bucketMinio,
        doc.objetoKeyMinio,
      );

      const extractor = this.textExtractorFactory.resolve(doc.mimeType, doc.extension);
      const extracted = await extractor.extract(buffer, doc.mimeType, doc.nombreOriginal);
      const duracionMs = Date.now() - startTime;

      await this.prisma.$transaction(async (tx) => {
        const currentDoc = await tx.documento.findUnique({
          where: { id: documentoId },
          select: {
            id: true,
            versionActual: true,
            deletedAt: true,
          },
        });

        if (!currentDoc || currentDoc.deletedAt !== null || currentDoc.versionActual !== version) {
          await tx.colaIndexacion.updateMany({
            where: { id: colaId },
            data: {
              estado: EstadoColaIndexacion.COMPLETADO,
              duracionMs,
              mensajeError: null,
            },
          });
          return;
        }

        await tx.documentoContenidoFts.upsert({
          where: { documentoId },
          update: {
            textoExtraido: extracted.textoExtraido,
            metodoExtraccion: extracted.metodoExtraccion,
            confianzaOcr: extracted.confianzaOcr,
            idiomaDetectado: extracted.idiomaDetectado,
            procesadoEn: new Date(),
          },
          create: {
            documentoId,
            textoExtraido: extracted.textoExtraido,
            metodoExtraccion: extracted.metodoExtraccion,
            confianzaOcr: extracted.confianzaOcr,
            idiomaDetectado: extracted.idiomaDetectado,
            procesadoEn: new Date(),
          },
        });

        await tx.documento.update({
          where: { id: documentoId },
          data: {
            estadoIndexacion: EstadoIndexacion.INDEXADO,
          },
        });

        await tx.colaIndexacion.updateMany({
          where: { id: colaId },
          data: {
            estado: EstadoColaIndexacion.COMPLETADO,
            duracionMs,
            mensajeError: null,
          },
        });
      });
    } catch (error: unknown) {
      const duracionMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      // Si el documento ya fue eliminado mientras se procesaba (ej. cleanup), salir sin error
      const stillExists = await this.prisma.documento.findFirst({
        where: {
          id: documentoId,
          deletedAt: null,
          versionActual: version,
        },
        select: { id: true },
      });

      if (!stillExists) {
        this.logger.debug(
          `Documento ${documentoId} v${version} fue eliminado o reemplazado durante OCR; omitiendo reintentos.`,
        );
        return;
      }

      const maxAttempts = job.opts.attempts ?? this.maxAttempts;
      const isLastAttempt = job.attemptsMade + 1 >= maxAttempts;

      await this.prisma.colaIndexacion.updateMany({
        where: { id: colaId },
        data: {
          estado: isLastAttempt
            ? EstadoColaIndexacion.FALLIDO
            : EstadoColaIndexacion.REINTENTANDO,
          mensajeError: errorMessage.slice(0, 2000),
          duracionMs,
        },
      });

      if (isLastAttempt) {
        await this.prisma.documento.updateMany({
          where: {
            id: documentoId,
            versionActual: version,
            deletedAt: null,
          },
          data: {
            estadoIndexacion: EstadoIndexacion.ERROR,
          },
        });
      }

      throw error;
    }
  }
}
