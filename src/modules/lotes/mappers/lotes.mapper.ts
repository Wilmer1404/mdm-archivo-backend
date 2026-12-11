import { EstadoExpediente, EstadoLote, Prisma } from '@prisma/client';

export type LoteListRecord = Prisma.LoteDigitalizacionGetPayload<{
  include: {
    departamento: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
      };
    };
    responsable: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
        correo: true;
      };
    };
    _count: {
      select: {
        expedientes: {
          where: {
            deletedAt: null;
          };
        };
      };
    };
  };
}>;

export type LoteDetailRecord = Prisma.LoteDigitalizacionGetPayload<{
  include: {
    departamento: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
      };
    };
    responsable: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
        correo: true;
      };
    };
    expedientes: {
      where: {
        deletedAt: null;
      };
      select: {
        id: true;
        codigoExpediente: true;
        anio: true;
        asunto: true;
        estado: true;
        creadoEn: true;
        _count: {
          select: {
            documentos: {
              where: {
                deletedAt: null;
              };
            };
          };
        };
      };
      orderBy: {
        creadoEn: 'desc';
      };
    };
    _count: {
      select: {
        expedientes: {
          where: {
            deletedAt: null;
          };
        };
      };
    };
  };
}>;

export interface LoteResponse {
  id: string;
  codigoLote: string;
  anioDocumental: number;
  ubicacionFisica: string | null;
  totalEstimado: number;
  totalProcesado: number;
  porcentajeAvance: number;
  estado: EstadoLote;
  creadoEn: string;
  cerradoEn: string | null;
  departamento: { id: number; sigla: string; nombre: string } | null;
  responsable: {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
    correo: string;
  };
  totalExpedientes: number;
}

export interface LoteDetailResponse extends LoteResponse {
  expedientes: {
    id: string;
    codigoExpediente: string;
    anio: number;
    asunto: string;
    estado: EstadoExpediente;
    totalDocumentos: number;
    creadoEn: string;
  }[];
}

export interface ResumenCampanaAnio {
  anioDocumental: number;
  totalLotes: number;
  lotesCerradosOVerificados: number;
  totalEstimado: number;
  totalProcesado: number;
  porcentajeAvance: number;
}

export interface ResumenCampanaResponse {
  totalLotes: number;
  lotesAbiertos: number;
  lotesEnProceso: number;
  lotesCerrados: number;
  lotesVerificados: number;
  lotesCerradosOVerificados: number;
  totalEstimado: number;
  totalProcesado: number;
  porcentajeGlobal: number;
  porAnio: ResumenCampanaAnio[];
}

function calcPercentage(processed: number, estimated: number): number {
  if (estimated <= 0) {
    return processed > 0 ? 100 : 0;
  }
  return Math.min(100, Math.round((processed / estimated) * 10000) / 100);
}

export class LotesMapper {
  static toResponse(record: LoteListRecord): LoteResponse {
    return {
      id: record.id,
      codigoLote: record.codigoLote,
      anioDocumental: record.anioDocumental,
      ubicacionFisica: record.ubicacionFisica,
      totalEstimado: record.totalEstimado,
      totalProcesado: record.totalProcesado,
      porcentajeAvance: calcPercentage(record.totalProcesado, record.totalEstimado),
      estado: record.estado,
      creadoEn: record.creadoEn.toISOString(),
      cerradoEn: record.cerradoEn ? record.cerradoEn.toISOString() : null,
      departamento: record.departamento
        ? {
            id: record.departamento.id,
            sigla: record.departamento.sigla,
            nombre: record.departamento.nombre,
          }
        : null,
      responsable: {
        id: record.responsable.id,
        dni: record.responsable.dni,
        nombres: record.responsable.nombres,
        apellidos: record.responsable.apellidos,
        correo: record.responsable.correo,
      },
      totalExpedientes: record._count.expedientes,
    };
  }

  static toDetailResponse(record: LoteDetailRecord): LoteDetailResponse {
    return {
      ...this.toResponse(record),
      expedientes: record.expedientes.map((exp) => ({
        id: exp.id,
        codigoExpediente: exp.codigoExpediente,
        anio: exp.anio,
        asunto: exp.asunto,
        estado: exp.estado,
        totalDocumentos: exp._count.documentos,
        creadoEn: exp.creadoEn.toISOString(),
      })),
    };
  }

  static calcPercentage(processed: number, estimated: number): number {
    return calcPercentage(processed, estimated);
  }
}
