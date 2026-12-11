import { Permiso, Prisma } from '@prisma/client';

export type RoleWithPermisosAndCount = Prisma.RoleGetPayload<{
  include: {
    permisos: {
      include: {
        permiso: true;
      };
    };
    _count: {
      select: {
        usuarios: {
          where: {
            deletedAt: null;
          };
        };
      };
    };
  };
}>;

export interface PermisoResponse {
  id: number;
  codigo: string;
  modulo: string;
  descripcion: string | null;
}

export interface RoleResponse {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  creadoEn: string;
  totalUsuarios: number;
  permisos: PermisoResponse[];
}

export class RolesMapper {
  static toPermisoResponse(permiso: Permiso): PermisoResponse {
    return {
      id: permiso.id,
      codigo: permiso.codigo,
      modulo: permiso.modulo,
      descripcion: permiso.descripcion,
    };
  }

  static toRoleResponse(role: RoleWithPermisosAndCount): RoleResponse {
    const permisos = role.permisos
      .map((rp) => this.toPermisoResponse(rp.permiso))
      .sort((a, b) =>
        a.modulo !== b.modulo
          ? a.modulo.localeCompare(b.modulo)
          : a.codigo.localeCompare(b.codigo),
      );

    return {
      id: role.id,
      codigo: role.codigo,
      nombre: role.nombre,
      descripcion: role.descripcion,
      activo: role.activo,
      creadoEn: role.creadoEn.toISOString(),
      totalUsuarios: role._count.usuarios,
      permisos,
    };
  }
}
