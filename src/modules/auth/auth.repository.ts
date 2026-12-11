import { Injectable } from '@nestjs/common';
import { PlataformaToken, Prisma, SesionToken } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { UsuarioAuthRecord } from './mappers/auth.mapper';

const usuarioAuthInclude = {
  rol: {
    include: {
      permisos: {
        include: {
          permiso: true,
        },
      },
    },
  },
  departamentos: {
    include: {
      departamento: {
        select: {
          id: true,
          sigla: true,
          nombre: true,
          activo: true,
        },
      },
    },
  },
} satisfies Prisma.UsuarioInclude;

export interface CreateSesionData {
  usuarioId: string;
  refreshTokenHash: string;
  plataforma: PlataformaToken;
  dispositivoInfo?: string | null;
  ipOrigen?: string | null;
  expiraEn: Date;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findUsuarioByDni(dni: string): Promise<UsuarioAuthRecord | null> {
    return this.prisma.usuario.findUnique({
      where: { dni },
      include: usuarioAuthInclude,
    });
  }

  async findUsuarioById(id: string): Promise<UsuarioAuthRecord | null> {
    return this.prisma.usuario.findUnique({
      where: { id },
      include: usuarioAuthInclude,
    });
  }

  async updateUltimoAcceso(usuarioId: string): Promise<Date> {
    const now = new Date();
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: { ultimoAcceso: now },
    });
    return now;
  }

  async createSesion(
    data: CreateSesionData,
    tx?: Prisma.TransactionClient,
  ): Promise<SesionToken> {
    const client = tx ?? this.prisma;
    return client.sesionToken.create({
      data: {
        usuarioId: data.usuarioId,
        refreshTokenHash: data.refreshTokenHash,
        plataforma: data.plataforma,
        dispositivoInfo: data.dispositivoInfo ?? null,
        ipOrigen: data.ipOrigen ?? null,
        expiraEn: data.expiraEn,
      },
    });
  }

  async findSesionByHash(refreshTokenHash: string): Promise<SesionToken | null> {
    return this.prisma.sesionToken.findUnique({
      where: { refreshTokenHash },
    });
  }

  async findSesionesActivas(usuarioId: string): Promise<SesionToken[]> {
    return this.prisma.sesionToken.findMany({
      where: {
        usuarioId,
        revocado: false,
        expiraEn: { gt: new Date() },
      },
      orderBy: { creadoEn: 'desc' },
    });
  }

  async findSesionByIdAndUsuario(
    sesionId: string,
    usuarioId: string,
  ): Promise<SesionToken | null> {
    return this.prisma.sesionToken.findFirst({
      where: {
        id: sesionId,
        usuarioId,
      },
    });
  }

  async revokeSesionById(
    sesionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    await client.sesionToken.update({
      where: { id: sesionId },
      data: { revocado: true },
    });
  }

  async revokeSesionByHashAndUsuario(
    refreshTokenHash: string,
    usuarioId: string,
  ): Promise<number> {
    const result = await this.prisma.sesionToken.updateMany({
      where: {
        refreshTokenHash,
        usuarioId,
        revocado: false,
      },
      data: { revocado: true },
    });
    return result.count;
  }

  async revokeAllSesionesByUsuario(
    usuarioId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const client = tx ?? this.prisma;
    const result = await client.sesionToken.updateMany({
      where: {
        usuarioId,
        revocado: false,
      },
      data: { revocado: true },
    });
    return result.count;
  }

  async rotateSesion(
    oldSesionId: string,
    newSesionData: CreateSesionData,
  ): Promise<{ rotated: boolean; newSesion: SesionToken | null }> {
    return this.prisma.$transaction(async (tx) => {
      const revoked = await tx.sesionToken.updateMany({
        where: {
          id: oldSesionId,
          revocado: false,
        },
        data: { revocado: true },
      });

      if (revoked.count === 0) {
        return { rotated: false, newSesion: null };
      }

      const newSesion = await this.createSesion(newSesionData, tx);
      return { rotated: true, newSesion };
    });
  }
}
