import { Injectable } from '@nestjs/common';
import {
  Departamento,
  EstadoDerivacion,
  EstadoExpediente,
  Prisma,
  TipoVinculoDepartamento,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { DerivacionWithRelations } from './mappers/derivaciones.mapper';

const derivacionInclude = {
  expediente: {
    select: {
      id: true,
      codigoExpediente: true,
      anio: true,
      asunto: true,
      estado: true,
      prioridad: true,
    },
  },
  departamentoOrigen: {
    select: {
      id: true,
      sigla: true,
      nombre: true,
    },
  },
  departamentoDestino: {
    select: {
      id: true,
      sigla: true,
      nombre: true,
    },
  },
  usuarioEnvia: {
    select: {
      id: true,
      dni: true,
      nombres: true,
      apellidos: true,
    },
  },
  usuarioRecibe: {
    select: {
      id: true,
      dni: true,
      nombres: true,
      apellidos: true,
    },
  },
} satisfies Prisma.ExpedienteDerivacionInclude;

@Injectable()
export class DerivacionesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findDepartamentosByIds(ids: number[]): Promise<Departamento[]> {
    return this.prisma.departamento.findMany({
      where: { id: { in: ids } },
    });
  }

  async createDerivacionAndGrantAccess(params: {
    expedienteId: string;
    departamentoOrigenId: number;
    departamentoDestinoId: number;
    usuarioEnviaId: string;
    tipoVinculo: TipoVinculoDepartamento;
    puedeEditar: boolean;
    observacion: string | null;
  }): Promise<DerivacionWithRelations> {
    return this.prisma.$transaction(async (tx) => {
      const existingLink = await tx.expedienteDepartamento.findUnique({
        where: {
          expedienteId_departamentoId: {
            expedienteId: params.expedienteId,
            departamentoId: params.departamentoDestinoId,
          },
        },
      });

      if (!existingLink) {
        await tx.expedienteDepartamento.create({
          data: {
            expedienteId: params.expedienteId,
            departamentoId: params.departamentoDestinoId,
            tipoVinculo: params.tipoVinculo,
            puedeEditar: params.puedeEditar,
            asignadoPorId: params.usuarioEnviaId,
          },
        });
      } else if (existingLink.tipoVinculo !== TipoVinculoDepartamento.PROPIETARIO) {
        await tx.expedienteDepartamento.update({
          where: {
            expedienteId_departamentoId: {
              expedienteId: params.expedienteId,
              departamentoId: params.departamentoDestinoId,
            },
          },
          data: {
            tipoVinculo: params.tipoVinculo,
            puedeEditar: existingLink.puedeEditar || params.puedeEditar,
            asignadoPorId: params.usuarioEnviaId,
          },
        });
      }

      await tx.expediente.updateMany({
        where: {
          id: params.expedienteId,
          estado: EstadoExpediente.REGISTRADO,
        },
        data: {
          estado: EstadoExpediente.EN_TRAMITE,
          actualizadoPorId: params.usuarioEnviaId,
        },
      });

      return tx.expedienteDerivacion.create({
        data: {
          expedienteId: params.expedienteId,
          departamentoOrigenId: params.departamentoOrigenId,
          departamentoDestinoId: params.departamentoDestinoId,
          usuarioEnviaId: params.usuarioEnviaId,
          observacion: params.observacion,
          estado: EstadoDerivacion.ENVIADO,
        },
        include: derivacionInclude,
      });
    });
  }

  async findPaginated(
    where: Prisma.ExpedienteDerivacionWhereInput,
    page: number,
    limit: number,
  ): Promise<{ items: DerivacionWithRelations[]; total: number }> {
    const skip = (page - 1) * limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.expedienteDerivacion.findMany({
        where,
        orderBy: { fechaEnvio: 'desc' },
        skip,
        take: limit,
        include: derivacionInclude,
      }),
      this.prisma.expedienteDerivacion.count({ where }),
    ]);

    return { items, total };
  }

  async findByExpediente(expedienteId: string): Promise<DerivacionWithRelations[]> {
    return this.prisma.expedienteDerivacion.findMany({
      where: { expedienteId },
      orderBy: { fechaEnvio: 'desc' },
      include: derivacionInclude,
    });
  }

  async findById(id: string): Promise<DerivacionWithRelations | null> {
    return this.prisma.expedienteDerivacion.findUnique({
      where: { id },
      include: derivacionInclude,
    });
  }

  async updateEstado(
    id: string,
    data: {
      estado: EstadoDerivacion;
      usuarioRecibeId: string;
      fechaRecepcion: Date;
      observacion?: string;
    },
  ): Promise<DerivacionWithRelations> {
    return this.prisma.expedienteDerivacion.update({
      where: { id },
      data,
      include: derivacionInclude,
    });
  }
}
