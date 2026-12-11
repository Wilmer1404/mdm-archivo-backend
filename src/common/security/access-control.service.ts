import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { NivelAccesoDocumento, Prisma, TipoVinculoDepartamento } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

export type ExpedienteAccessMode = 'READ' | 'WRITE';

const GLOBAL_VISIBILITY_ROLES = new Set<string>(['ADMIN', 'ARCHIVO_CENTRAL']);

const DOCUMENTO_ACCESS_RANK: Record<NivelAccesoDocumento, number> = {
  LECTURA: 1,
  DESCARGA: 2,
  EDICION: 3,
};

@Injectable()
export class AccessControlService {
  constructor(private readonly prisma: PrismaService) {}

  hasGlobalVisibility(user: AuthenticatedUser): boolean {
    return GLOBAL_VISIBILITY_ROLES.has(user.rolCodigo);
  }

  getUserDepartamentoIds(user: AuthenticatedUser): number[] {
    return user.departamentos.map((depto) => depto.id);
  }

  buildExpedienteVisibilityWhere(user: AuthenticatedUser): Prisma.ExpedienteWhereInput {
    if (this.hasGlobalVisibility(user)) {
      return {};
    }

    const deptoIds = this.getUserDepartamentoIds(user);
    return {
      departamentos: {
        some: {
          departamentoId: { in: deptoIds },
        },
      },
    };
  }

  async assertExpedienteAccess(
    user: AuthenticatedUser,
    expedienteId: string,
    mode: ExpedienteAccessMode = 'READ',
  ): Promise<void> {
    const expediente = await this.prisma.expediente.findFirst({
      where: {
        id: expedienteId,
        deletedAt: null,
      },
      select: {
        id: true,
        departamentos: {
          select: {
            departamentoId: true,
            tipoVinculo: true,
            puedeEditar: true,
          },
        },
      },
    });

    if (!expediente) {
      throw new NotFoundException(`Expediente con ID ${expedienteId} no encontrado`);
    }

    if (this.hasGlobalVisibility(user)) {
      return;
    }

    const userDeptSet = new Set(this.getUserDepartamentoIds(user));
    const matchingLinks = expediente.departamentos.filter((link) =>
      userDeptSet.has(link.departamentoId),
    );

    if (matchingLinks.length === 0) {
      throw new ForbiddenException(
        'No cuenta con acceso departamental autorizado para este expediente',
      );
    }

    if (mode === 'WRITE') {
      const canWrite = matchingLinks.some(
        (link) =>
          link.puedeEditar ||
          link.tipoVinculo === TipoVinculoDepartamento.PROPIETARIO ||
          link.tipoVinculo === TipoVinculoDepartamento.ASIGNADO,
      );

      if (!canWrite) {
        throw new ForbiddenException(
          'Su departamento solo dispone de acceso de consulta/copia sobre este expediente',
        );
      }
    }
  }

  async assertDocumentoAccess(
    user: AuthenticatedUser,
    documentoId: string,
    requiredLevel: NivelAccesoDocumento = NivelAccesoDocumento.LECTURA,
  ): Promise<{ expedienteId: string }> {
    const documento = await this.prisma.documento.findFirst({
      where: {
        id: documentoId,
        deletedAt: null,
      },
      select: {
        id: true,
        expedienteId: true,
        expediente: {
          select: {
            id: true,
            deletedAt: true,
          },
        },
        departamentos: {
          select: {
            departamentoId: true,
            nivelAcceso: true,
          },
        },
      },
    });

    if (!documento || documento.expediente.deletedAt !== null) {
      throw new NotFoundException(`Documento con ID ${documentoId} no encontrado`);
    }

    const expedienteMode: ExpedienteAccessMode =
      requiredLevel === NivelAccesoDocumento.EDICION ? 'WRITE' : 'READ';

    await this.assertExpedienteAccess(user, documento.expedienteId, expedienteMode);

    if (this.hasGlobalVisibility(user)) {
      return { expedienteId: documento.expedienteId };
    }

    if (documento.departamentos.length === 0) {
      return { expedienteId: documento.expedienteId };
    }

    const userDeptSet = new Set(this.getUserDepartamentoIds(user));
    const matchingDocLinks = documento.departamentos.filter((link) =>
      userDeptSet.has(link.departamentoId),
    );

    if (matchingDocLinks.length === 0) {
      throw new ForbiddenException(
        'Este documento tiene visibilidad restringida a departamentos específicos',
      );
    }

    const requiredRank = DOCUMENTO_ACCESS_RANK[requiredLevel];
    const maxUserRank = Math.max(
      ...matchingDocLinks.map((link) => DOCUMENTO_ACCESS_RANK[link.nivelAcceso]),
    );

    if (maxUserRank < requiredRank) {
      throw new ForbiddenException(
        `Su departamento requiere nivel de acceso '${requiredLevel}' para esta operación sobre el documento`,
      );
    }

    return { expedienteId: documento.expedienteId };
  }

  canReadDocumentoFromLoaded(
    user: AuthenticatedUser,
    docDepartamentos: readonly { departamentoId: number; nivelAcceso: NivelAccesoDocumento }[],
  ): boolean {
    if (this.hasGlobalVisibility(user) || docDepartamentos.length === 0) {
      return true;
    }

    const userDeptSet = new Set(this.getUserDepartamentoIds(user));
    return docDepartamentos.some((link) => userDeptSet.has(link.departamentoId));
  }
}
