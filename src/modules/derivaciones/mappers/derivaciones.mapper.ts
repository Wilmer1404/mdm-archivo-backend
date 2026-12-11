import { EstadoDerivacion, EstadoExpediente, PrioridadExpediente, Prisma } from '@prisma/client';

export type DerivacionWithRelations = Prisma.ExpedienteDerivacionGetPayload<{
  include: {
    expediente: {
      select: {
        id: true;
        codigoExpediente: true;
        anio: true;
        asunto: true;
        estado: true;
        prioridad: true;
      };
    };
    departamentoOrigen: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
      };
    };
    departamentoDestino: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
      };
    };
    usuarioEnvia: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
      };
    };
    usuarioRecibe: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
      };
    };
  };
}>;

export interface DerivacionResponse {
  id: string;
  estado: EstadoDerivacion;
  observacion: string | null;
  fechaEnvio: string;
  fechaRecepcion: string | null;
  expediente: {
    id: string;
    codigoExpediente: string;
    anio: number;
    asunto: string;
    estado: EstadoExpediente;
    prioridad: PrioridadExpediente;
  };
  departamentoOrigen: {
    id: number;
    sigla: string;
    nombre: string;
  };
  departamentoDestino: {
    id: number;
    sigla: string;
    nombre: string;
  };
  usuarioEnvia: {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
  };
  usuarioRecibe: {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
  } | null;
}

export class DerivacionesMapper {
  static toResponse(record: DerivacionWithRelations): DerivacionResponse {
    return {
      id: record.id,
      estado: record.estado,
      observacion: record.observacion,
      fechaEnvio: record.fechaEnvio.toISOString(),
      fechaRecepcion: record.fechaRecepcion ? record.fechaRecepcion.toISOString() : null,
      expediente: {
        id: record.expediente.id,
        codigoExpediente: record.expediente.codigoExpediente,
        anio: record.expediente.anio,
        asunto: record.expediente.asunto,
        estado: record.expediente.estado,
        prioridad: record.expediente.prioridad,
      },
      departamentoOrigen: {
        id: record.departamentoOrigen.id,
        sigla: record.departamentoOrigen.sigla,
        nombre: record.departamentoOrigen.nombre,
      },
      departamentoDestino: {
        id: record.departamentoDestino.id,
        sigla: record.departamentoDestino.sigla,
        nombre: record.departamentoDestino.nombre,
      },
      usuarioEnvia: {
        id: record.usuarioEnvia.id,
        dni: record.usuarioEnvia.dni,
        nombres: record.usuarioEnvia.nombres,
        apellidos: record.usuarioEnvia.apellidos,
      },
      usuarioRecibe: record.usuarioRecibe
        ? {
            id: record.usuarioRecibe.id,
            dni: record.usuarioRecibe.dni,
            nombres: record.usuarioRecibe.nombres,
            apellidos: record.usuarioRecibe.apellidos,
          }
        : null,
    };
  }
}
