import { Injectable } from '@nestjs/common';
import { EstadoColaIndexacion, EstadoIndexacion, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryColaOcrDto } from './dto/query-cola-ocr.dto';
import { ColaOcrWithDocumento } from './mappers/ocr.mapper';

const colaInclude = {
  documento: {
    select: {
      id: true,
      titulo: true,
      nombreOriginal: true,
      extension: true,
      versionActual: true,
      estadoIndexacion: true,
      expediente: {
        select: {
          id: true,
          codigoExpediente: true,
          anio: true,
        },
      },
    },
  },
} satisfies Prisma.ColaIndexacionInclude;

@Injectable()
export class OcrRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getResumenDbMetrics(): Promise<{
    porEstado: Record<EstadoIndexacion, number>;
    totalCompletados: number;
    totalFallidos: number;
    duracionPromedioMs: number;
  }> {
    const [docGroups, completadosAgg, totalFallidos] = await this.prisma.$transaction([
      this.prisma.documento.groupBy({
        by: ['estadoIndexacion'],
        where: {
          deletedAt: null,
          expediente: { deletedAt: null },
        },
        orderBy: { estadoIndexacion: 'asc' },
        _count: {
          _all: true,
        },
      }),
      this.prisma.colaIndexacion.aggregate({
        where: { estado: EstadoColaIndexacion.COMPLETADO },
        _count: { _all: true },
        _avg: { duracionMs: true },
      }),
      this.prisma.colaIndexacion.count({
        where: { estado: EstadoColaIndexacion.FALLIDO },
      }),
    ]);

    const porEstado: Record<EstadoIndexacion, number> = {
      PENDIENTE: 0,
      PROCESANDO: 0,
      INDEXADO: 0,
      ERROR: 0,
      NO_APLICA: 0,
    };

    for (const row of docGroups) {
      porEstado[row.estadoIndexacion] =
        typeof row._count === 'object' && row._count !== null ? (row._count._all ?? 0) : 0;
    }

    return {
      porEstado,
      totalCompletados: completadosAgg._count._all,
      totalFallidos,
      duracionPromedioMs: Math.round(completadosAgg._avg.duracionMs ?? 0),
    };
  }

  async findColaPaginated(
    query: QueryColaOcrDto,
  ): Promise<{ items: ColaOcrWithDocumento[]; total: number }> {
    const where: Prisma.ColaIndexacionWhereInput = {};

    if (query.estado !== undefined) {
      where.estado = query.estado;
    }

    if (query.documentoId) {
      where.documentoId = query.documentoId;
    }

    if (query.expedienteId) {
      where.documento = {
        expedienteId: query.expedienteId,
      };
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { mensajeError: { contains: term, mode: 'insensitive' } },
        { documento: { titulo: { contains: term, mode: 'insensitive' } } },
        { documento: { nombreOriginal: { contains: term, mode: 'insensitive' } } },
        {
          documento: {
            expediente: { codigoExpediente: { contains: term, mode: 'insensitive' } },
          },
        },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.colaIndexacion.findMany({
        where,
        orderBy: [{ actualizadoEn: 'desc' }, { creadoEn: 'desc' }],
        skip,
        take: query.limit,
        include: colaInclude,
      }),
      this.prisma.colaIndexacion.count({ where }),
    ]);

    return { items, total };
  }

  async findActiveDocumentoForReprocess(documentoId: string): Promise<{
    id: string;
    versionActual: number;
    expedienteId: string;
    titulo: string;
  } | null> {
    return this.prisma.documento.findFirst({
      where: {
        id: documentoId,
        deletedAt: null,
        expediente: { deletedAt: null },
      },
      select: {
        id: true,
        versionActual: true,
        expedienteId: true,
        titulo: true,
      },
    });
  }

  async findAllFailedDocuments(): Promise<{ id: string; versionActual: number }[]> {
    return this.prisma.documento.findMany({
      where: {
        estadoIndexacion: EstadoIndexacion.ERROR,
        deletedAt: null,
        expediente: { deletedAt: null },
      },
      select: {
        id: true,
        versionActual: true,
      },
    });
  }

  async prepareReprocessRecord(
    documentoId: string,
    maxIntentos: number,
  ): Promise<{ colaId: string }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.documento.update({
        where: { id: documentoId },
        data: { estadoIndexacion: EstadoIndexacion.PENDIENTE },
      });

      const cola = await tx.colaIndexacion.create({
        data: {
          documentoId,
          estado: EstadoColaIndexacion.EN_COLA,
          maxIntentos,
        },
        select: { id: true },
      });

      return { colaId: cola.id };
    });
  }

  async updateColaJobId(colaId: string, jobIdBullmq: string): Promise<void> {
    await this.prisma.colaIndexacion.updateMany({
      where: { id: colaId },
      data: { jobIdBullmq: jobIdBullmq.slice(0, 100) },
    });
  }

  async markColaEnqueueFailed(colaId: string, mensajeError: string): Promise<void> {
    await this.prisma.colaIndexacion.updateMany({
      where: { id: colaId },
      data: {
        estado: EstadoColaIndexacion.FALLIDO,
        mensajeError: mensajeError.slice(0, 2000),
      },
    });
  }
}
