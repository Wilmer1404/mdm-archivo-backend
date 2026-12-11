import { Injectable } from '@nestjs/common';
import { Permiso, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RoleWithPermisosAndCount } from './mappers/roles.mapper';

const roleInclude = {
  permisos: {
    include: {
      permiso: true,
    },
  },
  _count: {
    select: {
      usuarios: {
        where: {
          deletedAt: null,
        },
      },
    },
  },
} satisfies Prisma.RoleInclude;

@Injectable()
export class RolesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAllActiveRoles(): Promise<RoleWithPermisosAndCount[]> {
    return this.prisma.role.findMany({
      where: { activo: true },
      orderBy: { id: 'asc' },
      include: roleInclude,
    });
  }

  async findRoleById(id: number): Promise<RoleWithPermisosAndCount | null> {
    return this.prisma.role.findUnique({
      where: { id },
      include: roleInclude,
    });
  }

  async findAllPermisos(): Promise<Permiso[]> {
    return this.prisma.permiso.findMany({
      orderBy: [{ modulo: 'asc' }, { codigo: 'asc' }],
    });
  }

  async findPermisosByIds(ids: number[]): Promise<Permiso[]> {
    if (ids.length === 0) {
      return [];
    }
    return this.prisma.permiso.findMany({
      where: { id: { in: ids } },
    });
  }

  async replaceRolePermisos(
    rolId: number,
    permisoIds: number[],
  ): Promise<RoleWithPermisosAndCount> {
    return this.prisma.$transaction(async (tx) => {
      await tx.rolPermiso.deleteMany({
        where: { rolId },
      });

      if (permisoIds.length > 0) {
        await tx.rolPermiso.createMany({
          data: permisoIds.map((permisoId) => ({
            rolId,
            permisoId,
          })),
          skipDuplicates: true,
        });
      }

      return tx.role.findUniqueOrThrow({
        where: { id: rolId },
        include: roleInclude,
      });
    });
  }
}
