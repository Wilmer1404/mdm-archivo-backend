import { Prisma } from '@prisma/client';

export type AuditoriaEventoWithRelations = Prisma.AuditoriaEventoGetPayload<{
  include: {
    usuario: {
      select: {
        id: true;
        dni: true;
        nombres: true;
        apellidos: true;
        correo: true;
      };
    };
    departamento: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
      };
    };
  };
}>;

export interface AuditoriaUsuarioResumen {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  correo: string;
}

export interface AuditoriaDepartamentoResumen {
  id: number;
  sigla: string;
  nombre: string;
}

export interface AuditoriaEventoResponse {
  id: string;
  accion: string;
  entidadTipo: string;
  entidadId: string | null;
  detalleJson: Prisma.JsonValue | null;
  ipOrigen: string | null;
  userAgent: string | null;
  creadoEn: string;
  usuario: AuditoriaUsuarioResumen | null;
  departamento: AuditoriaDepartamentoResumen | null;
}

export class AuditoriaMapper {
  static toResponse(evento: AuditoriaEventoWithRelations): AuditoriaEventoResponse {
    return {
      id: evento.id.toString(),
      accion: evento.accion,
      entidadTipo: evento.entidadTipo,
      entidadId: evento.entidadId,
      detalleJson: evento.detalleJson,
      ipOrigen: evento.ipOrigen,
      userAgent: evento.userAgent,
      creadoEn: evento.creadoEn.toISOString(),
      usuario: evento.usuario
        ? {
            id: evento.usuario.id,
            dni: evento.usuario.dni,
            nombres: evento.usuario.nombres,
            apellidos: evento.usuario.apellidos,
            correo: evento.usuario.correo,
          }
        : null,
      departamento: evento.departamento
        ? {
            id: evento.departamento.id,
            sigla: evento.departamento.sigla,
            nombre: evento.departamento.nombre,
          }
        : null,
    };
  }
}
