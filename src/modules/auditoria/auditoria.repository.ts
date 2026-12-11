import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryAuditoriaDto } from './dto/query-auditoria.dto';
import { AuditoriaEventoWithRelations } from './mappers/auditoria.mapper';

export interface CreateAuditoriaData {
  usuarioId?: string | null;
  departamentoId?: number | null;
  accion: string;
  entidadTipo: string;
  entidadId?: string | null;
  detalleJson?: Prisma.InputJsonValue | null;
  ipOrigen?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditoriaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: CreateAuditoriaData,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;

    await client.auditoriaEvento.create({
      data: {
        usuarioId: data.usuarioId ?? null,
        departamentoId: data.departamentoId ?? null,
        accion: data.accion.slice(0, 60),
        entidadTipo: data.entidadTipo.slice(0, 50),
        entidadId: data.entidadId ? data.entidadId.slice(0, 64) : null,
        detalleJson: data.detalleJson ?? Prisma.JsonNull,
        ipOrigen: data.ipOrigen ? data.ipOrigen.slice(0, 45) : null,
        userAgent: data.userAgent ? data.userAgent.slice(0, 500) : null,
      },
    });
  }

  async findPaginated(
    query: QueryAuditoriaDto,
  ): Promise<{ items: AuditoriaEventoWithRelations[]; total: number }> {
    const where: Prisma.AuditoriaEventoWhereInput = {};

    if (query.usuarioId) {
      where.usuarioId = query.usuarioId;
    }

    if (query.departamentoId !== undefined) {
      where.departamentoId = query.departamentoId;
    }

    if (query.accion) {
      where.accion = {
        contains: query.accion.trim(),
        mode: 'insensitive',
      };
    }

    if (query.entidadTipo) {
      where.entidadTipo = {
        contains: query.entidadTipo.trim(),
        mode: 'insensitive',
      };
    }

    if (query.fechaDesde || query.fechaHasta) {
      where.creadoEn = {
        ...(query.fechaDesde ? { gte: new Date(query.fechaDesde) } : {}),
        ...(query.fechaHasta ? { lte: new Date(query.fechaHasta) } : {}),
      };
    }

    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditoriaEvento.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        skip,
        take: query.limit,
        include: {
          usuario: {
            select: {
              id: true,
              dni: true,
              nombres: true,
              apellidos: true,
              correo: true,
            },
          },
          departamento: {
            select: {
              id: true,
              sigla: true,
              nombre: true,
            },
          },
        },
      }),
      this.prisma.auditoriaEvento.count({ where }),
    ]);

    return { items, total };
  }
}
