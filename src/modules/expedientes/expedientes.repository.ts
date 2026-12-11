import { Injectable } from '@nestjs/common';
import {
  Departamento,
  EstadoExpediente,
  EstadoIndexacion,
  Etiqueta,
  NivelConfidencialidad,
  PrioridadExpediente,
  Prisma,
  TipoVinculoDepartamento,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryExpedientesDto } from './dto/expediente.dto';
import {
  ExpedienteDetailRecord,
  ExpedienteListRecord,
} from './mappers/expedientes.mapper';

const listInclude = {
  administrado: {
    select: {
      id: true,
      tipoDocumento: true,
      numeroDocumento: true,
      nombreRazonSocial: true,
    },
  },
  departamentos: {
    include: {
      departamento: {
        select: {
          id: true,
          sigla: true,
          nombre: true,
        },
      },
    },
  },
  etiquetas: {
    include: {
      etiqueta: true,
    },
  },
  documentos: {
    where: {
      deletedAt: null,
    },
    select: {
      extension: true,
      estadoIndexacion: true,
    },
  },
} satisfies Prisma.ExpedienteInclude;

const detailInclude = {
  administrado: {
    select: {
      id: true,
      tipoPersona: true,
      tipoDocumento: true,
      numeroDocumento: true,
      nombreRazonSocial: true,
      telefono: true,
      correo: true,
    },
  },
  lote: {
    select: {
      id: true,
      codigoLote: true,
      anioDocumental: true,
      estado: true,
    },
  },
  registradoPor: {
    select: {
      id: true,
      dni: true,
      nombres: true,
      apellidos: true,
    },
  },
  actualizadoPor: {
    select: {
      id: true,
      dni: true,
      nombres: true,
      apellidos: true,
    },
  },
  departamentos: {
    include: {
      departamento: {
        select: {
          id: true,
          sigla: true,
          nombre: true,
        },
      },
    },
  },
  etiquetas: {
    include: {
      etiqueta: true,
    },
  },
  documentos: {
    where: {
      deletedAt: null,
    },
    orderBy: {
      creadoEn: 'desc',
    },
    include: {
      tipoDocumento: {
        select: {
          id: true,
          codigo: true,
          nombre: true,
        },
      },
      departamentos: {
        select: {
          departamentoId: true,
          nivelAcceso: true,
        },
      },
    },
  },
  _count: {
    select: {
      derivaciones: true,
    },
  },
} satisfies Prisma.ExpedienteInclude;

export interface CreateExpedienteRepoData {
  codigoExpediente: string;
  anio: number;
  asunto: string;
  descripcion: string | null;
  administradoId: string | null;
  loteId: string | null;
  prioridad: PrioridadExpediente;
  estado: EstadoExpediente;
  nivelConfidencialidad: NivelConfidencialidad;
  foliosTotales: number;
  fechaDocumentoOrigen: Date | null;
  registradoPorId: string;
  departamentos: {
    departamentoId: number;
    tipoVinculo: TipoVinculoDepartamento;
    puedeEditar: boolean;
  }[];
  etiquetasIds: number[];
}

@Injectable()
export class ExpedientesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getKpiMetrics(visibilityWhere: Prisma.ExpedienteWhereInput): Promise<{
    totalExpedientesActivos: number;
    totalDocumentos: number;
    documentosIndexados: number;
    documentosPendientesOProcesando: number;
    documentosErrorOcr: number;
    loteTotalEstimado: number;
    loteTotalProcesado: number;
  }> {
    const expWhere: Prisma.ExpedienteWhereInput = {
      AND: [{ deletedAt: null }, visibilityWhere],
    };

    const docBaseWhere: Prisma.DocumentoWhereInput = {
      deletedAt: null,
      expediente: expWhere,
    };

    const [
      totalExpedientesActivos,
      totalDocumentos,
      documentosIndexados,
      documentosPendientesOProcesando,
      documentosErrorOcr,
      loteAgg,
    ] = await this.prisma.$transaction([
      this.prisma.expediente.count({ where: expWhere }),
      this.prisma.documento.count({ where: docBaseWhere }),
      this.prisma.documento.count({
        where: { ...docBaseWhere, estadoIndexacion: EstadoIndexacion.INDEXADO },
      }),
      this.prisma.documento.count({
        where: {
          ...docBaseWhere,
          estadoIndexacion: { in: [EstadoIndexacion.PENDIENTE, EstadoIndexacion.PROCESANDO] },
        },
      }),
      this.prisma.documento.count({
        where: { ...docBaseWhere, estadoIndexacion: EstadoIndexacion.ERROR },
      }),
      this.prisma.loteDigitalizacion.aggregate({
        _sum: {
          totalEstimado: true,
          totalProcesado: true,
        },
      }),
    ]);

    return {
      totalExpedientesActivos,
      totalDocumentos,
      documentosIndexados,
      documentosPendientesOProcesando,
      documentosErrorOcr,
      loteTotalEstimado: loteAgg._sum.totalEstimado ?? 0,
      loteTotalProcesado: loteAgg._sum.totalProcesado ?? 0,
    };
  }

  async findPaginated(
    query: QueryExpedientesDto,
    visibilityWhere: Prisma.ExpedienteWhereInput,
  ): Promise<{ items: ExpedienteListRecord[]; total: number }> {
    const filters: Prisma.ExpedienteWhereInput[] = [{ deletedAt: null }, visibilityWhere];

    if (query.anio !== undefined) {
      filters.push({ anio: query.anio });
    }

    if (query.estado !== undefined) {
      filters.push({ estado: query.estado });
    }

    if (query.prioridad !== undefined) {
      filters.push({ prioridad: query.prioridad });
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

      filters.push({
        departamentos: {
          some: { departamentoId: { in: departamentoIds } },
        },
      });
    }

    if (query.administradoId) {
      filters.push({ administradoId: query.administradoId });
    }

    if (query.loteId) {
      filters.push({ loteId: query.loteId });
    }

    if (query.etiquetaId !== undefined) {
      filters.push({
        etiquetas: {
          some: { etiquetaId: query.etiquetaId },
        },
      });
    }

    if (query.extension) {
      filters.push({
        documentos: {
          some: {
            deletedAt: null,
            extension: {
              equals: query.extension,
              mode: 'insensitive',
            },
          },
        },
      });
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      filters.push({
        OR: [
          { codigoExpediente: { contains: term, mode: 'insensitive' } },
          { asunto: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.ExpedienteWhereInput = { AND: filters };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.expediente.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }],
        skip,
        take: query.limit,
        include: listInclude,
      }),
      this.prisma.expediente.count({ where }),
    ]);

    return { items, total };
  }

  async findByIdDetail(id: string): Promise<ExpedienteDetailRecord | null> {
    return this.prisma.expediente.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: detailInclude,
    });
  }

  async findByCodigo(codigoExpediente: string): Promise<{ id: string } | null> {
    return this.prisma.expediente.findUnique({
      where: { codigoExpediente },
      select: { id: true },
    });
  }

  async findLatestAutoCodigoForYear(anio: number): Promise<string | null> {
    const prefix = `EXP-${anio}-`;
    const record = await this.prisma.expediente.findFirst({
      where: {
        codigoExpediente: {
          startsWith: prefix,
          endsWith: '-MDM',
        },
      },
      orderBy: {
        codigoExpediente: 'desc',
      },
      select: {
        codigoExpediente: true,
      },
    });
    return record?.codigoExpediente ?? null;
  }

  async existsAdministrado(id: string): Promise<boolean> {
    const found = await this.prisma.administrado.findUnique({
      where: { id },
      select: { id: true },
    });
    return found !== null;
  }

  async existsLote(id: string): Promise<boolean> {
    const found = await this.prisma.loteDigitalizacion.findUnique({
      where: { id },
      select: { id: true },
    });
    return found !== null;
  }

  async findDepartamentosByIds(ids: number[]): Promise<Departamento[]> {
    if (ids.length === 0) return [];
    return this.prisma.departamento.findMany({
      where: { id: { in: ids } },
    });
  }

  async findEtiquetasByIds(ids: number[]): Promise<Etiqueta[]> {
    if (ids.length === 0) return [];
    return this.prisma.etiqueta.findMany({
      where: { id: { in: ids } },
    });
  }

  async createWithRelations(data: CreateExpedienteRepoData): Promise<ExpedienteListRecord> {
    return this.prisma.$transaction(async (tx) => {
      return tx.expediente.create({
        data: {
          codigoExpediente: data.codigoExpediente,
          anio: data.anio,
          asunto: data.asunto,
          descripcion: data.descripcion,
          administradoId: data.administradoId,
          loteId: data.loteId,
          prioridad: data.prioridad,
          estado: data.estado,
          nivelConfidencialidad: data.nivelConfidencialidad,
          foliosTotales: data.foliosTotales,
          fechaDocumentoOrigen: data.fechaDocumentoOrigen,
          registradoPorId: data.registradoPorId,
          departamentos: {
            createMany: {
              data: data.departamentos.map((d) => ({
                departamentoId: d.departamentoId,
                tipoVinculo: d.tipoVinculo,
                puedeEditar: d.puedeEditar,
                asignadoPorId: data.registradoPorId,
              })),
            },
          },
          etiquetas:
            data.etiquetasIds.length > 0
              ? {
                  createMany: {
                    data: data.etiquetasIds.map((etiquetaId) => ({
                      etiquetaId,
                    })),
                  },
                }
              : undefined,
        },
        include: listInclude,
      });
    });
  }

  async updateWithEtiquetas(
    id: string,
    data: Prisma.ExpedienteUncheckedUpdateInput,
    etiquetasIds?: number[],
  ): Promise<ExpedienteListRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.expediente.update({
        where: { id },
        data,
      });

      if (etiquetasIds !== undefined) {
        await tx.expedienteEtiqueta.deleteMany({
          where: { expedienteId: id },
        });
        if (etiquetasIds.length > 0) {
          await tx.expedienteEtiqueta.createMany({
            data: etiquetasIds.map((etiquetaId) => ({
              expedienteId: id,
              etiquetaId,
            })),
          });
        }
      }

      return tx.expediente.findUniqueOrThrow({
        where: { id },
        include: listInclude,
      });
    });
  }

  async softDelete(id: string, actualizadoPorId: string): Promise<void> {
    await this.prisma.expediente.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        estado: EstadoExpediente.ANULADO,
        actualizadoPorId,
      },
    });
  }

  async findExpedienteDepartamentos(
    expedienteId: string,
  ): Promise<{ departamentoId: number; tipoVinculo: TipoVinculoDepartamento }[]> {
    return this.prisma.expedienteDepartamento.findMany({
      where: { expedienteId },
      select: {
        departamentoId: true,
        tipoVinculo: true,
      },
    });
  }

  async upsertDepartamentoLink(params: {
    expedienteId: string;
    departamentoId: number;
    tipoVinculo: TipoVinculoDepartamento;
    puedeEditar: boolean;
    asignadoPorId: string;
  }): Promise<ExpedienteListRecord> {
    await this.prisma.expedienteDepartamento.upsert({
      where: {
        expedienteId_departamentoId: {
          expedienteId: params.expedienteId,
          departamentoId: params.departamentoId,
        },
      },
      update: {
        tipoVinculo: params.tipoVinculo,
        puedeEditar: params.puedeEditar,
        asignadoPorId: params.asignadoPorId,
      },
      create: {
        expedienteId: params.expedienteId,
        departamentoId: params.departamentoId,
        tipoVinculo: params.tipoVinculo,
        puedeEditar: params.puedeEditar,
        asignadoPorId: params.asignadoPorId,
      },
    });

    return this.prisma.expediente.findUniqueOrThrow({
      where: { id: params.expedienteId },
      include: listInclude,
    });
  }

  async deleteDepartamentoLink(
    expedienteId: string,
    departamentoId: number,
  ): Promise<void> {
    await this.prisma.expedienteDepartamento.delete({
      where: {
        expedienteId_departamentoId: {
          expedienteId,
          departamentoId,
        },
      },
    });
  }
}
