import { PlataformaToken, Prisma, SesionToken } from '@prisma/client';
import {
  AuthenticatedUser,
  AuthenticatedUserDepartamento,
} from '../../../common/interfaces/authenticated-user.interface';

export type UsuarioAuthRecord = Prisma.UsuarioGetPayload<{
  include: {
    rol: {
      include: {
        permisos: {
          include: {
            permiso: true;
          };
        };
      };
    };
    departamentos: {
      include: {
        departamento: {
          select: {
            id: true;
            sigla: true;
            nombre: true;
            activo: true;
          };
        };
      };
    };
  };
}>;

export interface AuthUsuarioPerfilResponse {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  correo: string;
  cargo: string | null;
  activo: boolean;
  ultimoAcceso: string | null;
  rol: {
    id: number;
    codigo: string;
    nombre: string;
  };
  permisos: string[];
  departamentos: AuthenticatedUserDepartamento[];
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  usuario: AuthUsuarioPerfilResponse;
}

export interface SesionActivaResponse {
  id: string;
  plataforma: PlataformaToken;
  dispositivoInfo: string | null;
  ipOrigen: string | null;
  expiraEn: string;
  creadoEn: string;
}

export class AuthMapper {
  static toAuthenticatedUser(usuario: UsuarioAuthRecord): AuthenticatedUser {
    const permisos = usuario.rol.permisos
      .map((rp) => rp.permiso.codigo)
      .sort((a, b) => a.localeCompare(b));

    const departamentos: AuthenticatedUserDepartamento[] = usuario.departamentos
      .filter((ud) => ud.departamento.activo)
      .map((ud) => ({
        id: ud.departamento.id,
        sigla: ud.departamento.sigla,
        nombre: ud.departamento.nombre,
        esJefeArea: ud.esJefeArea,
      }));

    return {
      id: usuario.id,
      dni: usuario.dni,
      correo: usuario.correo,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      rolCodigo: usuario.rol.codigo,
      permisos,
      departamentos,
    };
  }

  static toPerfilResponse(usuario: UsuarioAuthRecord): AuthUsuarioPerfilResponse {
    const permisos = usuario.rol.permisos
      .map((rp) => rp.permiso.codigo)
      .sort((a, b) => a.localeCompare(b));

    const departamentos: AuthenticatedUserDepartamento[] = usuario.departamentos
      .filter((ud) => ud.departamento.activo)
      .map((ud) => ({
        id: ud.departamento.id,
        sigla: ud.departamento.sigla,
        nombre: ud.departamento.nombre,
        esJefeArea: ud.esJefeArea,
      }));

    return {
      id: usuario.id,
      dni: usuario.dni,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      correo: usuario.correo,
      cargo: usuario.cargo,
      activo: usuario.activo,
      ultimoAcceso: usuario.ultimoAcceso ? usuario.ultimoAcceso.toISOString() : null,
      rol: {
        id: usuario.rol.id,
        codigo: usuario.rol.codigo,
        nombre: usuario.rol.nombre,
      },
      permisos,
      departamentos,
    };
  }

  static toSesionResponse(sesion: SesionToken): SesionActivaResponse {
    return {
      id: sesion.id,
      plataforma: sesion.plataforma,
      dispositivoInfo: sesion.dispositivoInfo,
      ipOrigen: sesion.ipOrigen,
      expiraEn: sesion.expiraEn.toISOString(),
      creadoEn: sesion.creadoEn.toISOString(),
    };
  }
}
