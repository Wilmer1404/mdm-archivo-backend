import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildPaginatedResult, PaginatedResult } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { EnvConfig } from '../../config/env.validation';
import {
  ITikaHttpClient,
  TIKA_HTTP_CLIENT,
} from '../../infrastructure/ocr/extractors/text-extractor.interface';
import {
  IIndexQueueAdapter,
  INDEX_QUEUE_ADAPTER,
} from '../../infrastructure/ocr/queue/index-queue.interface';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { QueryColaOcrDto } from './dto/query-cola-ocr.dto';
import { ColaOcrItemResponse, OcrMapper, OcrResumenResponse } from './mappers/ocr.mapper';
import { OcrRepository } from './ocr.repository';

@Injectable()
export class OcrService {
  private readonly maxAttempts: number;

  constructor(
    private readonly ocrRepository: OcrRepository,
    @Inject(INDEX_QUEUE_ADAPTER) private readonly indexQueueAdapter: IIndexQueueAdapter,
    @Inject(TIKA_HTTP_CLIENT) private readonly tikaHttpClient: ITikaHttpClient,
    private readonly auditoriaService: AuditoriaService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.maxAttempts = configService.get('OCR_MAX_ATTEMPTS', { infer: true });
  }

  async obtenerResumen(actor: AuthenticatedUser): Promise<OcrResumenResponse> {
    this.assertMonitorPermission(actor);

    const [redis, tika, colaBullmq, dbMetrics] = await Promise.all([
      this.indexQueueAdapter.pingRedis(),
      this.tikaHttpClient.ping(),
      this.indexQueueAdapter.getQueueStats(),
      this.ocrRepository.getResumenDbMetrics(),
    ]);

    const totalDocs =
      dbMetrics.porEstado.PENDIENTE +
      dbMetrics.porEstado.PROCESANDO +
      dbMetrics.porEstado.INDEXADO +
      dbMetrics.porEstado.ERROR +
      dbMetrics.porEstado.NO_APLICA;

    const totalProcessedJobs = dbMetrics.totalCompletados + dbMetrics.totalFallidos;
    const tasaExitoPorcentaje =
      totalProcessedJobs > 0
        ? Math.round((dbMetrics.totalCompletados / totalProcessedJobs) * 10000) / 100
        : 100;

    return {
      salud: { redis, tika },
      colaBullmq,
      documentosPorEstado: {
        ...dbMetrics.porEstado,
        total: totalDocs,
      },
      rendimiento: {
        totalCompletados: dbMetrics.totalCompletados,
        totalFallidos: dbMetrics.totalFallidos,
        duracionPromedioMs: dbMetrics.duracionPromedioMs,
        tasaExitoPorcentaje,
      },
    };
  }

  async listarCola(
    query: QueryColaOcrDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedResult<ColaOcrItemResponse>> {
    this.assertMonitorPermission(actor);

    const { items, total } = await this.ocrRepository.findColaPaginated(query);
    return buildPaginatedResult(
      items.map((item) => OcrMapper.toColaItem(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async reprocesarDocumento(
    documentoId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ documentoId: string; colaId: string; jobIdBullmq: string; estado: string }> {
    const doc = await this.ocrRepository.findActiveDocumentoForReprocess(documentoId);
    if (!doc) {
      throw new NotFoundException(`Documento activo con ID ${documentoId} no encontrado`);
    }

    const { colaId, jobIdBullmq } = await this.encolarReproceso(doc.id, doc.versionActual);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'REPROCESAR_OCR',
      entidadTipo: 'Documento',
      entidadId: doc.id,
      detalleJson: {
        expedienteId: doc.expedienteId,
        titulo: doc.titulo,
        version: doc.versionActual,
        colaId,
        jobIdBullmq,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      documentoId: doc.id,
      colaId,
      jobIdBullmq,
      estado: 'EN_COLA',
    };
  }

  async reprocesarFallidos(
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ totalReencolados: number; documentoIds: string[] }> {
    const failedDocs = await this.ocrRepository.findAllFailedDocuments();
    const reencolados: string[] = [];

    for (const doc of failedDocs) {
      try {
        await this.encolarReproceso(doc.id, doc.versionActual);
        reencolados.push(doc.id);
      } catch {
        // Continúa con el resto del lote
      }
    }

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'REPROCESAR_OCR_LOTE',
      entidadTipo: 'ColaIndexacion',
      entidadId: null,
      detalleJson: {
        totalDetectados: failedDocs.length,
        totalReencolados: reencolados.length,
        documentoIds: reencolados,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      totalReencolados: reencolados.length,
      documentoIds: reencolados,
    };
  }

  private async encolarReproceso(
    documentoId: string,
    version: number,
  ): Promise<{ colaId: string; jobIdBullmq: string }> {
    const { colaId } = await this.ocrRepository.prepareReprocessRecord(
      documentoId,
      this.maxAttempts,
    );

    try {
      const jobIdBullmq = await this.indexQueueAdapter.enqueueDocument({
        documentoId,
        version,
        colaId,
      });
      await this.ocrRepository.updateColaJobId(colaId, jobIdBullmq);
      return { colaId, jobIdBullmq };
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      await this.ocrRepository.markColaEnqueueFailed(colaId, reason);
      throw error;
    }
  }

  private assertMonitorPermission(actor: AuthenticatedUser): void {
    if (actor.rolCodigo === 'ADMIN') {
      return;
    }

    const hasAccess =
      actor.permisos.includes('auditoria.ver') || actor.permisos.includes('ocr.reprocesar');

    if (!hasAccess) {
      throw new ForbiddenException(
        'Requiere el permiso auditoria.ver u ocr.reprocesar para consultar el monitor OCR',
      );
    }
  }
}
