import { EstadoColaIndexacion, EstadoIndexacion, Prisma } from '@prisma/client';
import { QueueStats, RedisHealthStatus } from '../../../infrastructure/ocr/queue/index-queue.interface';
import { TikaHealthStatus } from '../../../infrastructure/ocr/extractors/text-extractor.interface';

export type ColaOcrWithDocumento = Prisma.ColaIndexacionGetPayload<{
  include: {
    documento: {
      select: {
        id: true;
        titulo: true;
        nombreOriginal: true;
        extension: true;
        versionActual: true;
        estadoIndexacion: true;
        expediente: {
          select: {
            id: true;
            codigoExpediente: true;
            anio: true;
          };
        };
      };
    };
  };
}>;

export interface ColaOcrItemResponse {
  id: string;
  jobIdBullmq: string | null;
  estado: EstadoColaIndexacion;
  intentos: number;
  maxIntentos: number;
  mensajeError: string | null;
  duracionMs: number | null;
  creadoEn: string;
  actualizadoEn: string;
  documento: {
    id: string;
    titulo: string;
    nombreOriginal: string;
    extension: string;
    versionActual: number;
    estadoIndexacion: EstadoIndexacion;
    expediente: {
      id: string;
      codigoExpediente: string;
      anio: number;
    };
  };
}

export interface OcrResumenResponse {
  salud: {
    redis: RedisHealthStatus;
    tika: TikaHealthStatus;
  };
  colaBullmq: QueueStats;
  documentosPorEstado: {
    PENDIENTE: number;
    PROCESANDO: number;
    INDEXADO: number;
    ERROR: number;
    NO_APLICA: number;
    total: number;
  };
  rendimiento: {
    totalCompletados: number;
    totalFallidos: number;
    duracionPromedioMs: number;
    tasaExitoPorcentaje: number;
  };
}

export class OcrMapper {
  static toColaItem(record: ColaOcrWithDocumento): ColaOcrItemResponse {
    return {
      id: record.id,
      jobIdBullmq: record.jobIdBullmq,
      estado: record.estado,
      intentos: record.intentos,
      maxIntentos: record.maxIntentos,
      mensajeError: record.mensajeError,
      duracionMs: record.duracionMs,
      creadoEn: record.creadoEn.toISOString(),
      actualizadoEn: record.actualizadoEn.toISOString(),
      documento: {
        id: record.documento.id,
        titulo: record.documento.titulo,
        nombreOriginal: record.documento.nombreOriginal,
        extension: record.documento.extension,
        versionActual: record.documento.versionActual,
        estadoIndexacion: record.documento.estadoIndexacion,
        expediente: {
          id: record.documento.expediente.id,
          codigoExpediente: record.documento.expediente.codigoExpediente,
          anio: record.documento.expediente.anio,
        },
      },
    };
  }
}
