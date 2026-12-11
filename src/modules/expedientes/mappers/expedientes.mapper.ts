import {
  EstadoExpediente,
  EstadoIndexacion,
  NivelAccesoDocumento,
  NivelConfidencialidad,
  PrioridadExpediente,
  Prisma,
  TipoVinculoDepartamento,
} from '@prisma/client';

export type ExpedienteListRecord = Prisma.ExpedienteGetPayload<{
  include: {
    administrado: {
      select: {
        id: true;
        tipoDocumento: true;
        numeroDocumento: true;
        nombreRazonSocial: true;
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
    etiquetas: {
      include: {
        etiqueta: true;
      };
    };
    documentos: {
      where: {
        deletedAt: null;
      };
      select: {
        extension: true;
        estadoIndexacion: true;
      };
    };
  };
}>;

export type ExpedienteDetailRecord = Prisma.ExpedienteGetPayload<{
  include: {
    administrado: {
      select: {
        id: true;
        tipoPersona: true;
        tipoDocumento: true;
        numeroDocumento: true;
        nombreRazonSocial: true;
        telefono: true;
        correo: true;
      };
    };
    lote: {
      select: {
        id: true;
        codigoLote: true;
        anioDocumental: true;
        estado: true;
      };
    };
    registradoPor: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
      };
    };
    actualizadoPor: {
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
    etiquetas: {
      include: {
        etiqueta: true;
      };
    };
    documentos: {
      where: {
        deletedAt: null;
      };
      orderBy: {
        creadoEn: 'desc';
      };
      include: {
        tipoDocumento: {
          select: {
            id: true;
            codigo: true;
            nombre: true;
          };
        };
        departamentos: {
          select: {
            departamentoId: true;
            nivelAcceso: true;
          };
        };
      };
    };
    _count: {
      select: {
        derivaciones: true;
      };
    };
  };
}>;

export interface ResumenOcrExpediente {
  indexados: number;
  pendientes: number;
  procesando: number;
  errores: number;
  noAplica: number;
}

export interface ExpedienteDepartamentoResponse {
  id: number;
  sigla: string;
  nombre: string;
  tipoVinculo: TipoVinculoDepartamento;
  puedeEditar: boolean;
  asignadoEn: string;
}

export interface ExpedienteListItemResponse {
  id: string;
  codigoExpediente: string;
  anio: number;
  asunto: string;
  descripcion: string | null;
  prioridad: PrioridadExpediente;
  estado: EstadoExpediente;
  nivelConfidencialidad: NivelConfidencialidad;
  foliosTotales: number;
  fechaDocumentoOrigen: string | null;
  creadoEn: string;
  actualizadoEn: string;
  administrado: {
    id: string;
    tipoDocumento: string;
    numeroDocumento: string;
    nombreRazonSocial: string;
  } | null;
  departamentos: ExpedienteDepartamentoResponse[];
  etiquetas: { id: number; nombre: string; colorHex: string }[];
  totalDocumentos: number;
  extensiones: string[];
  resumenOcr: ResumenOcrExpediente;
}

export interface ExpedienteDocumentoItemResponse {
  id: string;
  numeroDocumento: string | null;
  titulo: string;
  nombreOriginal: string;
  extension: string;
  mimeType: string;
  tamanoBytes: number;
  versionActual: number;
  estadoIndexacion: EstadoIndexacion;
  fechaEmision: string | null;
  creadoEn: string;
  tipoDocumento: { id: number; codigo: string; nombre: string } | null;
  accesoRestringido: boolean;
}

export interface ExpedienteDetailResponse {
  id: string;
  codigoExpediente: string;
  anio: number;
  asunto: string;
  descripcion: string | null;
  prioridad: PrioridadExpediente;
  estado: EstadoExpediente;
  nivelConfidencialidad: NivelConfidencialidad;
  foliosTotales: number;
  fechaDocumentoOrigen: string | null;
  creadoEn: string;
  actualizadoEn: string;
  administrado: {
    id: string;
    tipoPersona: string;
    tipoDocumento: string;
    numeroDocumento: string;
    nombreRazonSocial: string;
    telefono: string | null;
    correo: string | null;
  } | null;
  lote: {
    id: string;
    codigoLote: string;
    anioDocumental: number;
    estado: string;
  } | null;
  registradoPor: {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
  };
  actualizadoPor: {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
  } | null;
  departamentos: ExpedienteDepartamentoResponse[];
  etiquetas: { id: number; nombre: string; colorHex: string }[];
  documentos: ExpedienteDocumentoItemResponse[];
  totalDocumentos: number;
  totalDerivaciones: number;
}

export interface ExpedientesResumenKpiResponse {
  totalExpedientesActivos: number;
  totalDocumentos: number;
  documentosIndexados: number;
  documentosPendientesOProcesando: number;
  documentosErrorOcr: number;
  porcentajeAvanceLotes: number;
}

export class ExpedientesMapper {
  static toListItem(record: ExpedienteListRecord): ExpedienteListItemResponse {
    const extensionesSet = new Set<string>();
    const resumenOcr: ResumenOcrExpediente = {
      indexados: 0,
      pendientes: 0,
      procesando: 0,
      errores: 0,
      noAplica: 0,
    };

    for (const doc of record.documentos) {
      extensionesSet.add(doc.extension.toLowerCase());
      switch (doc.estadoIndexacion) {
        case EstadoIndexacion.INDEXADO:
          resumenOcr.indexados += 1;
          break;
        case EstadoIndexacion.PENDIENTE:
          resumenOcr.pendientes += 1;
          break;
        case EstadoIndexacion.PROCESANDO:
          resumenOcr.procesando += 1;
          break;
        case EstadoIndexacion.ERROR:
          resumenOcr.errores += 1;
          break;
        case EstadoIndexacion.NO_APLICA:
          resumenOcr.noAplica += 1;
          break;
      }
    }

    return {
      id: record.id,
      codigoExpediente: record.codigoExpediente,
      anio: record.anio,
      asunto: record.asunto,
      descripcion: record.descripcion,
      prioridad: record.prioridad,
      estado: record.estado,
      nivelConfidencialidad: record.nivelConfidencialidad,
      foliosTotales: record.foliosTotales,
      fechaDocumentoOrigen: record.fechaDocumentoOrigen
        ? record.fechaDocumentoOrigen.toISOString().slice(0, 10)
        : null,
      creadoEn: record.creadoEn.toISOString(),
      actualizadoEn: record.actualizadoEn.toISOString(),
      administrado: record.administrado
        ? {
            id: record.administrado.id,
            tipoDocumento: record.administrado.tipoDocumento,
            numeroDocumento: record.administrado.numeroDocumento,
            nombreRazonSocial: record.administrado.nombreRazonSocial,
          }
        : null,
      departamentos: record.departamentos.map((ed) => ({
        id: ed.departamento.id,
        sigla: ed.departamento.sigla,
        nombre: ed.departamento.nombre,
        tipoVinculo: ed.tipoVinculo,
        puedeEditar: ed.puedeEditar,
        asignadoEn: ed.asignadoEn.toISOString(),
      })),
      etiquetas: record.etiquetas.map((ee) => ({
        id: ee.etiqueta.id,
        nombre: ee.etiqueta.nombre,
        colorHex: ee.etiqueta.colorHex,
      })),
      totalDocumentos: record.documentos.length,
      extensiones: Array.from(extensionesSet).sort((a, b) => a.localeCompare(b)),
      resumenOcr,
    };
  }

  static toDetailResponse(
    record: ExpedienteDetailRecord,
    filterDocumento: (
      docDepartamentos: readonly { departamentoId: number; nivelAcceso: NivelAccesoDocumento }[],
    ) => boolean,
  ): ExpedienteDetailResponse {
    const visibleDocs: ExpedienteDocumentoItemResponse[] = record.documentos
      .filter((doc) => filterDocumento(doc.departamentos))
      .map((doc) => ({
        id: doc.id,
        numeroDocumento: doc.numeroDocumento,
        titulo: doc.titulo,
        nombreOriginal: doc.nombreOriginal,
        extension: doc.extension,
        mimeType: doc.mimeType,
        tamanoBytes: Number(doc.tamanoBytes),
        versionActual: doc.versionActual,
        estadoIndexacion: doc.estadoIndexacion,
        fechaEmision: doc.fechaEmision ? doc.fechaEmision.toISOString().slice(0, 10) : null,
        creadoEn: doc.creadoEn.toISOString(),
        tipoDocumento: doc.tipoDocumento
          ? {
              id: doc.tipoDocumento.id,
              codigo: doc.tipoDocumento.codigo,
              nombre: doc.tipoDocumento.nombre,
            }
          : null,
        accesoRestringido: doc.departamentos.length > 0,
      }));

    return {
      id: record.id,
      codigoExpediente: record.codigoExpediente,
      anio: record.anio,
      asunto: record.asunto,
      descripcion: record.descripcion,
      prioridad: record.prioridad,
      estado: record.estado,
      nivelConfidencialidad: record.nivelConfidencialidad,
      foliosTotales: record.foliosTotales,
      fechaDocumentoOrigen: record.fechaDocumentoOrigen
        ? record.fechaDocumentoOrigen.toISOString().slice(0, 10)
        : null,
      creadoEn: record.creadoEn.toISOString(),
      actualizadoEn: record.actualizadoEn.toISOString(),
      administrado: record.administrado
        ? {
            id: record.administrado.id,
            tipoPersona: record.administrado.tipoPersona,
            tipoDocumento: record.administrado.tipoDocumento,
            numeroDocumento: record.administrado.numeroDocumento,
            nombreRazonSocial: record.administrado.nombreRazonSocial,
            telefono: record.administrado.telefono,
            correo: record.administrado.correo,
          }
        : null,
      lote: record.lote
        ? {
            id: record.lote.id,
            codigoLote: record.lote.codigoLote,
            anioDocumental: record.lote.anioDocumental,
            estado: record.lote.estado,
          }
        : null,
      registradoPor: {
        id: record.registradoPor.id,
        dni: record.registradoPor.dni,
        nombres: record.registradoPor.nombres,
        apellidos: record.registradoPor.apellidos,
      },
      actualizadoPor: record.actualizadoPor
        ? {
            id: record.actualizadoPor.id,
            dni: record.actualizadoPor.dni,
            nombres: record.actualizadoPor.nombres,
            apellidos: record.actualizadoPor.apellidos,
          }
        : null,
      departamentos: record.departamentos.map((ed) => ({
        id: ed.departamento.id,
        sigla: ed.departamento.sigla,
        nombre: ed.departamento.nombre,
        tipoVinculo: ed.tipoVinculo,
        puedeEditar: ed.puedeEditar,
        asignadoEn: ed.asignadoEn.toISOString(),
      })),
      etiquetas: record.etiquetas.map((ee) => ({
        id: ee.etiqueta.id,
        nombre: ee.etiqueta.nombre,
        colorHex: ee.etiqueta.colorHex,
      })),
      documentos: visibleDocs,
      totalDocumentos: visibleDocs.length,
      totalDerivaciones: record._count.derivaciones,
    };
  }
}
