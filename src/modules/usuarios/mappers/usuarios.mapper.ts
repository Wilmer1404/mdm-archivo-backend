import { Prisma } from '@prisma/client';

export type UsuarioWithRelations = Prisma.UsuarioGetPayload<{
  include: {
    rol: {
      select: {
        id: true;
        codigo: true;
        nombre: true;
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
      orderBy: {
        departamento: {
          nombre: 'asc';
        };
      };
    };
  };
}>;

export interface UsuarioDepartamentoResponse {
  id: number;
  sigla: string;
  nombre: string;
  esJefeArea: boolean;
}

export interface UsuarioResponse {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  correo: string;
  cargo: string | null;
  activo: boolean;
  ultimoAcceso: string | null;
  creadoEn: string;
  actualizadoEn: string;
  rol: {
    id: number;
    codigo: string;
    nombre: string;
  };
  departamentos: UsuarioDepartamentoResponse[];
}

export interface UsuarioDetailResponse extends UsuarioResponse {
  sesionesActivasCount: number;
}

export class UsuariosMapper {
  static toResponse(usuario: UsuarioWithRelations): UsuarioResponse {
    return {
      id: usuario.id,
      dni: usuario.dni,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      correo: usuario.correo,
      cargo: usuario.cargo,
      activo: usuario.activo,
      ultimoAcceso: usuario.ultimoAcceso ? usuario.ultimoAcceso.toISOString() : null,
      creadoEn: usuario.creadoEn.toISOString(),
      actualizadoEn: usuario.actualizadoEn.toISOString(),
      rol: {
        id: usuario.rol.id,
        codigo: usuario.rol.codigo,
        nombre: usuario.rol.nombre,
      },
      departamentos: usuario.departamentos.map((ud) => ({
        id: ud.departamento.id,
        sigla: ud.departamento.sigla,
        nombre: ud.departamento.nombre,
        esJefeArea: ud.esJefeArea,
      })),
    };
  }

  static toDetailResponse(
    usuario: UsuarioWithRelations,
    sesionesActivasCount: number,
  ): UsuarioDetailResponse {
    return {
      ...this.toResponse(usuario),
      sesionesActivasCount,
    };
  }
}
