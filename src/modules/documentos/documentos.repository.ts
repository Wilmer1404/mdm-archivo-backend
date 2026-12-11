import { Injectable } from '@nestjs/common';
import {
  Departamento,
  EstadoColaIndexacion,
  EstadoIndexacion,
  MetodoExtraccion,
  NivelAccesoDocumento,
  Prisma,
  TipoDocumento,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  DocumentoDetailRecord,
  DocumentoVersionRecord,
} from './mappers/documentos.mapper';

const documentoInclude = {
  tipoDocumento: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
      requiereOcr: true,
    },
  },
  subidoPor: {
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
  _count: {
    select: {
      versiones: true,
    },
  },
} satisfies Prisma.DocumentoInclude;

const versionInclude = {
  subidoPor: {
    select: {
      id: true,
      dni: true,
      nombres: true,
      apellidos: true,
    },
  },
} satisfies Prisma.DocumentoVersionInclude;

export interface CreateDocumentoWithVersionInput {
  expedienteId: string;
  loteId: string | null;
  tipoDocumentoId: number | null;
  numeroDocumento: string | null;
  titulo: string;
  nombreOriginal: string;
  extension: string;
  mimeType: string;
  tamanoBytes: bigint;
  bucketMinio: string;
  objetoKeyMinio: string;
  hashSha256: string;
  estadoIndexacion: EstadoIndexacion;
  fechaEmision: Date | null;
  subidoPorId: string;
  departamentosIds: number[];
}

export interface CreateNewVersionInput {
  documentoId: string;
  nuevaVersion: number;
  objetoKeyMinio: string;
  hashSha256: string;
  tamanoBytes: bigint;
  nombreOriginal: string;
  extension: string;
  mimeType: string;
  estadoIndexacion: EstadoIndexacion;
  motivoCambio: string;
  subidoPorId: string;
}

@Injectable()
export class DocumentosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findExpedienteHeader(expedienteId: string): Promise<{
    id: string;
    anio: number;
    codigoExpediente: string;
    loteId: string | null;
  } | null> {
    return this.prisma.expediente.findFirst({
      where: {
        id: expedienteId,
        deletedAt: null,
      },
      select: {
        id: true,
        anio: true,
        codigoExpediente: true,
        loteId: true,
      },
    });
  }

  async findTipoDocumentoById(id: number): Promise<TipoDocumento | null> {
    return this.prisma.tipoDocumento.findUnique({ where: { id } });
  }

  async findDepartamentosByIds(ids: number[]): Promise<Departamento[]> {
    if (ids.length === 0) return [];
    return this.prisma.departamento.findMany({
      where: { id: { in: ids } },
    });
  }

  async findByExpedienteAndHash(
    expedienteId: string,
    hashSha256: string,
  ): Promise<{ id: string; titulo: string; nombreOriginal: string; deletedAt: Date | null } | null> {
    return this.prisma.documento.findUnique({
      where: {
        expedienteId_hashSha256: {
          expedienteId,
          hashSha256,
        },
      },
      select: {
        id: true,
        titulo: true,
        nombreOriginal: true,
        deletedAt: true,
      },
    });
  }

  async createWithInitialVersion(
    input: CreateDocumentoWithVersionInput,
  ): Promise<DocumentoDetailRecord> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.documento.create({
        data: {
          expedienteId: input.expedienteId,
          tipoDocumentoId: input.tipoDocumentoId,
          numeroDocumento: input.numeroDocumento,
          titulo: input.titulo,
          nombreOriginal: input.nombreOriginal,
          extension: input.extension,
          mimeType: input.mimeType,
          tamanoBytes: input.tamanoBytes,
          bucketMinio: input.bucketMinio,
          objetoKeyMinio: input.objetoKeyMinio,
          hashSha256: input.hashSha256,
          versionActual: 1,
          estadoIndexacion: input.estadoIndexacion,
          fechaEmision: input.fechaEmision,
          subidoPorId: input.subidoPorId,
          versiones: {
            create: {
              numeroVersion: 1,
              objetoKeyMinio: input.objetoKeyMinio,
              hashSha256: input.hashSha256,
              tamanoBytes: input.tamanoBytes,
              motivoCambio: 'Versión inicial',
              subidoPorId: input.subidoPorId,
            },
          },
          departamentos:
            input.departamentosIds.length > 0
              ? {
                  createMany: {
                    data: input.departamentosIds.map((departamentoId) => ({
                      departamentoId,
                      nivelAcceso: NivelAccesoDocumento.DESCARGA,
                      asignadoPorId: input.subidoPorId,
                    })),
                  },
                }
              : undefined,
        },
        include: documentoInclude,
      });

      if (input.loteId) {
        await tx.loteDigitalizacion.update({
          where: { id: input.loteId },
          data: {
            totalProcesado: {
              increment: 1,
            },
          },
        });
      }

      return created;
    });
  }

  async findByIdDetail(id: string): Promise<DocumentoDetailRecord | null> {
    return this.prisma.documento.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: documentoInclude,
    });
  }

  async findByIdWithExpedienteHeader(id: string): Promise<
    | (DocumentoDetailRecord & {
        expediente: {
          id: string;
          anio: number;
          codigoExpediente: string;
        };
      })
    | null
  > {
    return this.prisma.documento.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: {
        ...documentoInclude,
        expediente: {
          select: {
            id: true,
            anio: true,
            codigoExpediente: true,
          },
        },
      },
    });
  }

  async addNewVersion(input: CreateNewVersionInput): Promise<DocumentoDetailRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.documentoVersion.create({
        data: {
          documentoId: input.documentoId,
          numeroVersion: input.nuevaVersion,
          objetoKeyMinio: input.objetoKeyMinio,
          hashSha256: input.hashSha256,
          tamanoBytes: input.tamanoBytes,
          motivoCambio: input.motivoCambio,
          subidoPorId: input.subidoPorId,
        },
      });

      return tx.documento.update({
        where: { id: input.documentoId },
        data: {
          versionActual: input.nuevaVersion,
          objetoKeyMinio: input.objetoKeyMinio,
          hashSha256: input.hashSha256,
          tamanoBytes: input.tamanoBytes,
          nombreOriginal: input.nombreOriginal,
          extension: input.extension,
          mimeType: input.mimeType,
          estadoIndexacion: input.estadoIndexacion,
        },
        include: documentoInclude,
      });
    });
  }

  async findVersiones(documentoId: string): Promise<DocumentoVersionRecord[]> {
    return this.prisma.documentoVersion.findMany({
      where: { documentoId },
      orderBy: { numeroVersion: 'desc' },
      include: versionInclude,
    });
  }

  async findVersionEspecifica(
    documentoId: string,
    numeroVersion: number,
  ): Promise<{ numeroVersion: number; objetoKeyMinio: string } | null> {
    return this.prisma.documentoVersion.findUnique({
      where: {
        documentoId_numeroVersion: {
          documentoId,
          numeroVersion,
        },
      },
      select: {
        numeroVersion: true,
        objetoKeyMinio: true,
      },
    });
  }

  async replaceDocumentoDepartamentos(
    documentoId: string,
    departamentos: { departamentoId: number; nivelAcceso: NivelAccesoDocumento }[],
    asignadoPorId: string,
  ): Promise<DocumentoDetailRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.documentoDepartamento.deleteMany({
        where: { documentoId },
      });

      if (departamentos.length > 0) {
        await tx.documentoDepartamento.createMany({
          data: departamentos.map((item) => ({
            documentoId,
            departamentoId: item.departamentoId,
            nivelAcceso: item.nivelAcceso,
            asignadoPorId,
          })),
        });
      }

      return tx.documento.findUniqueOrThrow({
        where: { id: documentoId },
        include: documentoInclude,
      });
    });
  }

  async softDelete(id: string): Promise<void> {
    await this.prisma.documento.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async createColaIndexacion(documentoId: string, maxIntentos: number): Promise<{ id: string }> {
    return this.prisma.colaIndexacion.create({
      data: {
        documentoId,
        estado: EstadoColaIndexacion.EN_COLA,
        maxIntentos,
      },
      select: { id: true },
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

  async findTextoOcrByDocumentoId(documentoId: string): Promise<{
    id: string;
    estadoIndexacion: EstadoIndexacion;
    contenidoFts: {
      textoExtraido: string;
      metodoExtraccion: MetodoExtraccion;
      confianzaOcr: Prisma.Decimal | null;
      idiomaDetectado: string;
      procesadoEn: Date;
    } | null;
  } | null> {
    return this.prisma.documento.findFirst({
      where: {
        id: documentoId,
        deletedAt: null,
      },
      select: {
        id: true,
        estadoIndexacion: true,
        contenidoFts: {
          select: {
            textoExtraido: true,
            metodoExtraccion: true,
            confianzaOcr: true,
            idiomaDetectado: true,
            procesadoEn: true,
          },
        },
      },
    });
  }
}
