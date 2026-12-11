import { Injectable } from '@nestjs/common';
import { EstadoLote, LoteDigitalizacion, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryLotesDto } from './dto/lote.dto';
import { LoteDetailRecord, LoteListRecord } from './mappers/lotes.mapper';

const loteListInclude = {
  departamento: {
    select: {
      id: true,
      sigla: true,
      nombre: true,
    },
  },
  responsable: {
    select: {
      id: true,
      dni: true,
      nombres: true,
      apellidos: true,
      correo: true,
    },
  },
  _count: {
    select: {
      expedientes: {
        where: {
          deletedAt: null,
        },
      },
    },
  },
} satisfies Prisma.LoteDigitalizacionInclude;

@Injectable()
export class LotesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAllSummaryRows(): Promise<
    {
      anioDocumental: number;
      estado: EstadoLote;
      totalEstimado: number;
      totalProcesado: number;
    }[]
  > {
    return this.prisma.loteDigitalizacion.findMany({
      select: {
        anioDocumental: true,
        estado: true,
        totalEstimado: true,
        totalProcesado: true,
      },
    });
  }

  async findPaginated(
    query: QueryLotesDto,
  ): Promise<{ items: LoteListRecord[]; total: number }> {
    const where: Prisma.LoteDigitalizacionWhereInput = {};

    if (query.anioDocumental !== undefined) {
      where.anioDocumental = query.anioDocumental;
    }

    if (query.departamentoId !== undefined) {
      const hijosActivos = await this.prisma.departamento.findMany({
        where: {
          padreId: query.departamentoId,
          activo: true,
        },
        select: { id: true },
      });
      const departamentoIds = [query.departamentoId, ...hijosActivos.map((hijo) => hijo.id)];
      where.departamentoId = { in: departamentoIds };
    }

    if (query.estado !== undefined) {
      where.estado = query.estado;
    }

    if (query.responsableId) {
      where.responsableId = query.responsableId;
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { codigoLote: { contains: term, mode: 'insensitive' } },
        { ubicacionFisica: { contains: term, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.loteDigitalizacion.findMany({
        where,
        orderBy: [{ anioDocumental: 'desc' }, { creadoEn: 'desc' }],
        skip,
        take: query.limit,
        include: loteListInclude,
      }),
      this.prisma.loteDigitalizacion.count({ where }),
    ]);

    return { items, total };
  }

  async findByIdDetail(id: string): Promise<LoteDetailRecord | null> {
    return this.prisma.loteDigitalizacion.findUnique({
      where: { id },
      include: {
        ...loteListInclude,
        expedientes: {
          where: { deletedAt: null },
          select: {
            id: true,
            codigoExpediente: true,
            anio: true,
            asunto: true,
            estado: true,
            creadoEn: true,
            _count: {
              select: {
                documentos: {
                  where: { deletedAt: null },
                },
              },
            },
          },
          orderBy: { creadoEn: 'desc' },
        },
      },
    });
  }

  async findById(id: string): Promise<LoteDigitalizacion | null> {
    return this.prisma.loteDigitalizacion.findUnique({ where: { id } });
  }

  async findByCodigo(codigoLote: string): Promise<LoteDigitalizacion | null> {
    return this.prisma.loteDigitalizacion.findUnique({ where: { codigoLote } });
  }

  async create(data: Prisma.LoteDigitalizacionUncheckedCreateInput): Promise<LoteListRecord> {
    return this.prisma.loteDigitalizacion.create({
      data,
      include: loteListInclude,
    });
  }

  async update(
    id: string,
    data: Prisma.LoteDigitalizacionUncheckedUpdateInput,
  ): Promise<LoteListRecord> {
    return this.prisma.loteDigitalizacion.update({
      where: { id },
      data,
      include: loteListInclude,
    });
  }

  async existsDepartamentoActivo(id: number): Promise<boolean> {
    const depto = await this.prisma.departamento.findFirst({
      where: { id, activo: true },
      select: { id: true },
    });
    return depto !== null;
  }

  async existsUsuarioActivo(id: string): Promise<boolean> {
    const user = await this.prisma.usuario.findFirst({
      where: { id, activo: true, deletedAt: null },
      select: { id: true },
    });
    return user !== null;
  }
}
