import {
  EstadoIndexacion,
  MetodoExtraccion,
  NivelAccesoDocumento,
  Prisma,
} from '@prisma/client';

export type DocumentoDetailRecord = Prisma.DocumentoGetPayload<{
  include: {
    tipoDocumento: {
      select: {
        id: true;
        codigo: true;
        nombre: true;
        requiereOcr: true;
      };
    };
    subidoPor: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
      };
    };
    departamentos: {
      include: {
        departamento: {
          select: {
            id: true;
            sigla: true;
            nombre: true;
          };
        };
      };
    };
    _count: {
      select: {
        versiones: true;
      };
    };
  };
}>;

export type DocumentoVersionRecord = Prisma.DocumentoVersionGetPayload<{
  include: {
    subidoPor: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
      };
    };
  };
}>;

export interface DocumentoDepartamentoAccesoResponse {
  id: number;
  sigla: string;
  nombre: string;
  nivelAcceso: NivelAccesoDocumento;
  asignadoEn: string;
}

export interface DocumentoResponse {
  id: string;
  expedienteId: string;
  numeroDocumento: string | null;
  titulo: string;
  nombreOriginal: string;
  extension: string;
  mimeType: string;
  tamanoBytes: number;
  bucketMinio: string;
  objetoKeyMinio: string;
  hashSha256: string;
  numeroPaginas: number | null;
  versionActual: number;
  estadoIndexacion: EstadoIndexacion;
  fechaEmision: string | null;
  creadoEn: string;
  actualizadoEn: string;
  tipoDocumento: {
    id: number;
    codigo: string;
    nombre: string;
    requiereOcr: boolean;
  } | null;
  subidoPor: {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
  };
  departamentos: DocumentoDepartamentoAccesoResponse[];
  accesoRestringido: boolean;
  totalVersiones: number;
}

export interface DocumentoVersionResponse {
  id: string;
  documentoId: string;
  numeroVersion: number;
  objetoKeyMinio: string;
  hashSha256: string;
  tamanoBytes: number;
  motivoCambio: string | null;
  creadoEn: string;
  subidoPor: {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
  };
}

export interface UploadDuplicadoItem {
  nombreOriginal: string;
  hashSha256: string;
  documentoExistenteId: string;
  motivo: string;
}

export interface UploadErrorItem {
  nombreOriginal: string;
  motivo: string;
}

export interface UploadDocumentosResult {
  aceptados: DocumentoResponse[];
  duplicados: UploadDuplicadoItem[];
  errores: UploadErrorItem[];
}

export interface UrlSeguraResponse {
  url: string;
  expiresInSeconds: number;
  nombreOriginal: string;
  mimeType: string;
  modo: 'previsualizar' | 'descargar';
  version: number;
}

export interface DocumentoTextoOcrResponse {
  documentoId: string;
  estadoIndexacion: EstadoIndexacion;
  textoExtraido: string;
  metodoExtraccion: MetodoExtraccion | null;
  confianzaOcr: number | null;
  idiomaDetectado: string | null;
  procesadoEn: string | null;
}

export class DocumentosMapper {
  static toResponse(record: DocumentoDetailRecord): DocumentoResponse {
    return {
      id: record.id,
      expedienteId: record.expedienteId,
      numeroDocumento: record.numeroDocumento,
      titulo: record.titulo,
      nombreOriginal: record.nombreOriginal,
      extension: record.extension,
      mimeType: record.mimeType,
      tamanoBytes: Number(record.tamanoBytes),
      bucketMinio: record.bucketMinio,
      objetoKeyMinio: record.objetoKeyMinio,
      hashSha256: record.hashSha256,
      numeroPaginas: record.numeroPaginas,
      versionActual: record.versionActual,
      estadoIndexacion: record.estadoIndexacion,
      fechaEmision: record.fechaEmision ? record.fechaEmision.toISOString().slice(0, 10) : null,
      creadoEn: record.creadoEn.toISOString(),
      actualizadoEn: record.actualizadoEn.toISOString(),
      tipoDocumento: record.tipoDocumento
        ? {
            id: record.tipoDocumento.id,
            codigo: record.tipoDocumento.codigo,
            nombre: record.tipoDocumento.nombre,
            requiereOcr: record.tipoDocumento.requiereOcr,
          }
        : null,
      subidoPor: {
        id: record.subidoPor.id,
        dni: record.subidoPor.dni,
        nombres: record.subidoPor.nombres,
        apellidos: record.subidoPor.apellidos,
      },
      departamentos: record.departamentos.map((dd) => ({
        id: dd.departamento.id,
        sigla: dd.departamento.sigla,
        nombre: dd.departamento.nombre,
        nivelAcceso: dd.nivelAcceso,
        asignadoEn: dd.asignadoEn.toISOString(),
      })),
      accesoRestringido: record.departamentos.length > 0,
      totalVersiones: record._count.versiones,
    };
  }

  static toVersionResponse(record: DocumentoVersionRecord): DocumentoVersionResponse {
    return {
      id: record.id,
      documentoId: record.documentoId,
      numeroVersion: record.numeroVersion,
      objetoKeyMinio: record.objetoKeyMinio,
      hashSha256: record.hashSha256,
      tamanoBytes: Number(record.tamanoBytes),
      motivoCambio: record.motivoCambio,
      creadoEn: record.creadoEn.toISOString(),
      subidoPor: {
        id: record.subidoPor.id,
        dni: record.subidoPor.dni,
        nombres: record.subidoPor.nombres,
        apellidos: record.subidoPor.apellidos,
      },
    };
  }
}
