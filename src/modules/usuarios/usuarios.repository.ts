import { Injectable } from '@nestjs/common';
import { Departamento, Prisma, Role, Usuario } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryUsuariosDto } from './dto/query-usuarios.dto';
import { UsuarioWithRelations } from './mappers/usuarios.mapper';

const usuarioInclude = {
  rol: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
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
    orderBy: {
      departamento: {
        nombre: 'asc',
      },
    },
  },
} satisfies Prisma.UsuarioInclude;

export interface CreateUsuarioRepoInput {
  dni: string;
  nombres: string;
  apellidos: string;
  correo: string;
  passwordHash: string;
  rolId: number;
  cargo: string | null;
  activo: boolean;
  departamentos: { departamentoId: number; esJefeArea: boolean }[];
}

export interface UpdateUsuarioRepoInput {
  dni?: string;
  nombres?: string;
  apellidos?: string;
  correo?: string;
  passwordHash?: string;
  rolId?: number;
  cargo?: string | null;
  activo?: boolean;
  departamentos?: { departamentoId: number; esJefeArea: boolean }[];
  revocarSesiones?: boolean;
}

@Injectable()
export class UsuariosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPaginated(
    query: QueryUsuariosDto,
  ): Promise<{ items: UsuarioWithRelations[]; total: number }> {
    const where: Prisma.UsuarioWhereInput = {
      deletedAt: null,
    };

    if (query.rolId !== undefined) {
      where.rolId = query.rolId;
    }

    if (query.activo !== undefined) {
      where.activo = query.activo;
    }

    if (query.departamentoId !== undefined) {
      where.departamentos = {
        some: {
          departamentoId: query.departamentoId,
        },
      };
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { dni: { contains: term, mode: 'insensitive' } },
        { nombres: { contains: term, mode: 'insensitive' } },
        { apellidos: { contains: term, mode: 'insensitive' } },
        { correo: { contains: term, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { apellidos: 'asc' }],
        skip,
        take: query.limit,
        include: usuarioInclude,
      }),
      this.prisma.usuario.count({ where }),
    ]);

    return { items, total };
  }

  async findByIdActiveRecord(id: string): Promise<UsuarioWithRelations | null> {
    return this.prisma.usuario.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: usuarioInclude,
    });
  }

  async countSesionesActivas(usuarioId: string): Promise<number> {
    return this.prisma.sesionToken.count({
      where: {
        usuarioId,
        revocado: false,
        expiraEn: { gt: new Date() },
      },
    });
  }

  async findByDni(dni: string): Promise<Usuario | null> {
    return this.prisma.usuario.findUnique({ where: { dni } });
  }

  async findByCorreo(correo: string): Promise<Usuario | null> {
    return this.prisma.usuario.findUnique({ where: { correo } });
  }

  async findRoleById(rolId: number): Promise<Role | null> {
    return this.prisma.role.findUnique({ where: { id: rolId } });
  }

  async findDepartamentosByIds(ids: number[]): Promise<Departamento[]> {
    if (ids.length === 0) {
      return [];
    }
    return this.prisma.departamento.findMany({
      where: { id: { in: ids } },
    });
  }

  async createWithDepartamentos(data: CreateUsuarioRepoInput): Promise<UsuarioWithRelations> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.usuario.create({
        data: {
          dni: data.dni,
          nombres: data.nombres,
          apellidos: data.apellidos,
          correo: data.correo,
          passwordHash: data.passwordHash,
          rolId: data.rolId,
          cargo: data.cargo,
          activo: data.activo,
          departamentos:
            data.departamentos.length > 0
              ? {
                  createMany: {
                    data: data.departamentos.map((d) => ({
                      departamentoId: d.departamentoId,
                      esJefeArea: d.esJefeArea,
                    })),
                  },
                }
              : undefined,
        },
        include: usuarioInclude,
      });

      return created;
    });
  }

  async updateWithDepartamentos(
    id: string,
    data: UpdateUsuarioRepoInput,
  ): Promise<{ usuario: UsuarioWithRelations; sesionesRevocadas: number }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id },
        data: {
          ...(data.dni !== undefined ? { dni: data.dni } : {}),
          ...(data.nombres !== undefined ? { nombres: data.nombres } : {}),
          ...(data.apellidos !== undefined ? { apellidos: data.apellidos } : {}),
          ...(data.correo !== undefined ? { correo: data.correo } : {}),
          ...(data.passwordHash !== undefined ? { passwordHash: data.passwordHash } : {}),
          ...(data.rolId !== undefined ? { rolId: data.rolId } : {}),
          ...(data.cargo !== undefined ? { cargo: data.cargo } : {}),
          ...(data.activo !== undefined ? { activo: data.activo } : {}),
        },
      });

      if (data.departamentos !== undefined) {
        await tx.usuarioDepartamento.deleteMany({
          where: { usuarioId: id },
        });

        if (data.departamentos.length > 0) {
          await tx.usuarioDepartamento.createMany({
            data: data.departamentos.map((d) => ({
              usuarioId: id,
              departamentoId: d.departamentoId,
              esJefeArea: d.esJefeArea,
            })),
          });
        }
      }

      let sesionesRevocadas = 0;
      if (data.revocarSesiones) {
        const result = await tx.sesionToken.updateMany({
          where: { usuarioId: id, revocado: false },
          data: { revocado: true },
        });
        sesionesRevocadas = result.count;
      }

      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id },
        include: usuarioInclude,
      });

      return { usuario, sesionesRevocadas };
    });
  }

  async softDeleteAndRevokeSesiones(id: string): Promise<{ sesionesRevocadas: number }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id },
        data: {
          activo: false,
          deletedAt: new Date(),
        },
      });

      const result = await tx.sesionToken.updateMany({
        where: {
          usuarioId: id,
          revocado: false,
        },
        data: { revocado: true },
      });

      return { sesionesRevocadas: result.count };
    });
  }

  async revokeAllSesiones(usuarioId: string): Promise<number> {
    const result = await this.prisma.sesionToken.updateMany({
      where: {
        usuarioId,
        revocado: false,
      },
      data: { revocado: true },
    });
    return result.count;
  }
}
