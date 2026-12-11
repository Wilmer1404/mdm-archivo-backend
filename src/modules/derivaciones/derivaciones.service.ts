import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoDerivacion, Prisma, TipoVinculoDepartamento } from '@prisma/client';
import { buildPaginatedResult, PaginatedResult } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AccessControlService } from '../../common/security/access-control.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { DerivacionesRepository } from './derivaciones.repository';
import {
  DerivarExpedienteDto,
  QueryDerivacionesDto,
  RechazarDerivacionDto,
} from './dto/derivacion.dto';
import { DerivacionesMapper, DerivacionResponse } from './mappers/derivaciones.mapper';

@Injectable()
export class DerivacionesService {
  constructor(
    private readonly derivacionesRepository: DerivacionesRepository,
    private readonly accessControlService: AccessControlService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async derivar(
    expedienteId: string,
    dto: DerivarExpedienteDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DerivacionResponse> {
    if (dto.departamentoOrigenId === dto.departamentoDestinoId) {
      throw new BadRequestException(
        'El departamento origen y el departamento destino no pueden ser el mismo',
      );
    }

    await this.accessControlService.assertExpedienteAccess(actor, expedienteId, 'WRITE');

    const deptos = await this.derivacionesRepository.findDepartamentosByIds([
      dto.departamentoOrigenId,
      dto.departamentoDestinoId,
    ]);
    const deptoMap = new Map(deptos.map((d) => [d.id, d]));

    const origen = deptoMap.get(dto.departamentoOrigenId);
    const destino = deptoMap.get(dto.departamentoDestinoId);

    if (!origen || !origen.activo) {
      throw new BadRequestException(
        `El departamento origen con ID ${dto.departamentoOrigenId} no existe o está inactivo`,
      );
    }
    if (!destino || !destino.activo) {
      throw new BadRequestException(
        `El departamento destino con ID ${dto.departamentoDestinoId} no existe o está inactivo`,
      );
    }

    if (!this.accessControlService.hasGlobalVisibility(actor)) {
      const userDeptIds = new Set(this.accessControlService.getUserDepartamentoIds(actor));
      if (!userDeptIds.has(dto.departamentoOrigenId)) {
        throw new ForbiddenException(
          `Solo puede derivar desde un departamento asignado a su usuario ('${origen.sigla}' no está en sus áreas)`,
        );
      }
    }

    const puedeEditar =
      dto.puedeEditar !== undefined
        ? dto.puedeEditar
        : dto.tipoVinculo === TipoVinculoDepartamento.ASIGNADO;

    const creada = await this.derivacionesRepository.createDerivacionAndGrantAccess({
      expedienteId,
      departamentoOrigenId: dto.departamentoOrigenId,
      departamentoDestinoId: dto.departamentoDestinoId,
      usuarioEnviaId: actor.id,
      tipoVinculo: dto.tipoVinculo,
      puedeEditar,
      observacion: dto.observacion ?? null,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: dto.departamentoOrigenId,
      accion: 'DERIVAR_EXPEDIENTE',
      entidadTipo: 'ExpedienteDerivacion',
      entidadId: creada.id,
      detalleJson: {
        expedienteId,
        codigoExpediente: creada.expediente.codigoExpediente,
        origen: origen.sigla,
        destino: destino.sigla,
        tipoVinculo: dto.tipoVinculo,
        puedeEditar,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return DerivacionesMapper.toResponse(creada);
  }

  async listar(
    query: QueryDerivacionesDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedResult<DerivacionResponse>> {
    const filters: Prisma.ExpedienteDerivacionWhereInput[] = [
      {
        expediente: {
          deletedAt: null,
        },
      },
    ];

    const isGlobal = this.accessControlService.hasGlobalVisibility(actor);
    const userDeptIds = this.accessControlService.getUserDepartamentoIds(actor);

    if (!isGlobal) {
      if (query.bandeja === 'recibidos') {
        filters.push({ departamentoDestinoId: { in: userDeptIds } });
      } else if (query.bandeja === 'enviados') {
        filters.push({ departamentoOrigenId: { in: userDeptIds } });
      } else {
        filters.push({
          OR: [
            { departamentoDestinoId: { in: userDeptIds } },
            { departamentoOrigenId: { in: userDeptIds } },
          ],
        });
      }
    } else if (query.departamentoId !== undefined) {
      if (query.bandeja === 'recibidos') {
        filters.push({ departamentoDestinoId: query.departamentoId });
      } else if (query.bandeja === 'enviados') {
        filters.push({ departamentoOrigenId: query.departamentoId });
      } else {
        filters.push({
          OR: [
            { departamentoDestinoId: query.departamentoId },
            { departamentoOrigenId: query.departamentoId },
          ],
        });
      }
    } else if (query.bandeja === 'recibidos' && userDeptIds.length > 0) {
      filters.push({ departamentoDestinoId: { in: userDeptIds } });
    } else if (query.bandeja === 'enviados' && userDeptIds.length > 0) {
      filters.push({ departamentoOrigenId: { in: userDeptIds } });
    }

    if (!isGlobal && query.departamentoId !== undefined) {
      if (query.bandeja === 'recibidos') {
        filters.push({ departamentoDestinoId: query.departamentoId });
      } else if (query.bandeja === 'enviados') {
        filters.push({ departamentoOrigenId: query.departamentoId });
      } else {
        filters.push({
          OR: [
            { departamentoDestinoId: query.departamentoId },
            { departamentoOrigenId: query.departamentoId },
          ],
        });
      }
    }

    if (query.estado !== undefined) {
      filters.push({ estado: query.estado });
    }

    if (query.expedienteId) {
      filters.push({ expedienteId: query.expedienteId });
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      filters.push({
        OR: [
          { observacion: { contains: term, mode: 'insensitive' } },
          { expediente: { codigoExpediente: { contains: term, mode: 'insensitive' } } },
          { expediente: { asunto: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }

    const { items, total } = await this.derivacionesRepository.findPaginated(
      { AND: filters },
      query.page,
      query.limit,
    );

    return buildPaginatedResult(
      items.map((item) => DerivacionesMapper.toResponse(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async listarPorExpediente(
    expedienteId: string,
    actor: AuthenticatedUser,
  ): Promise<DerivacionResponse[]> {
    await this.accessControlService.assertExpedienteAccess(actor, expedienteId, 'READ');
    const items = await this.derivacionesRepository.findByExpediente(expedienteId);
    return items.map((item) => DerivacionesMapper.toResponse(item));
  }

  async recibir(
    derivacionId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DerivacionResponse> {
    const derivacion = await this.derivacionesRepository.findById(derivacionId);
    if (!derivacion) {
      throw new NotFoundException(`Derivación con ID ${derivacionId} no encontrada`);
    }

    if (derivacion.estado !== EstadoDerivacion.ENVIADO) {
      throw new BadRequestException(
        `Solo se pueden recepcionar derivaciones en estado ENVIADO (estado actual: ${derivacion.estado})`,
      );
    }

    this.assertCanActAsReceiver(actor, derivacion.departamentoDestinoId);

    const actualizada = await this.derivacionesRepository.updateEstado(derivacionId, {
      estado: EstadoDerivacion.RECIBIDO,
      usuarioRecibeId: actor.id,
      fechaRecepcion: new Date(),
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: derivacion.departamentoDestinoId,
      accion: 'RECIBIR_DERIVACION',
      entidadTipo: 'ExpedienteDerivacion',
      entidadId: actualizada.id,
      detalleJson: {
        expedienteId: actualizada.expediente.id,
        codigoExpediente: actualizada.expediente.codigoExpediente,
        destino: actualizada.departamentoDestino.sigla,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return DerivacionesMapper.toResponse(actualizada);
  }

  async rechazar(
    derivacionId: string,
    dto: RechazarDerivacionDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DerivacionResponse> {
    const derivacion = await this.derivacionesRepository.findById(derivacionId);
    if (!derivacion) {
      throw new NotFoundException(`Derivación con ID ${derivacionId} no encontrada`);
    }

    if (derivacion.estado !== EstadoDerivacion.ENVIADO) {
      throw new BadRequestException(
        `Solo se pueden rechazar derivaciones en estado ENVIADO (estado actual: ${derivacion.estado})`,
      );
    }

    this.assertCanActAsReceiver(actor, derivacion.departamentoDestinoId);

    const actualizada = await this.derivacionesRepository.updateEstado(derivacionId, {
      estado: EstadoDerivacion.RECHAZADO,
      usuarioRecibeId: actor.id,
      fechaRecepcion: new Date(),
      observacion: dto.observacion,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: derivacion.departamentoDestinoId,
      accion: 'RECHAZAR_DERIVACION',
      entidadTipo: 'ExpedienteDerivacion',
      entidadId: actualizada.id,
      detalleJson: {
        expedienteId: actualizada.expediente.id,
        codigoExpediente: actualizada.expediente.codigoExpediente,
        motivoRechazo: dto.observacion,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return DerivacionesMapper.toResponse(actualizada);
  }

  private assertCanActAsReceiver(actor: AuthenticatedUser, departamentoDestinoId: number): void {
    if (actor.rolCodigo === 'ADMIN') {
      return;
    }

    const userDeptIds = new Set(this.accessControlService.getUserDepartamentoIds(actor));
    if (!userDeptIds.has(departamentoDestinoId)) {
      throw new ForbiddenException(
        'Solo usuarios pertenecientes al departamento destino pueden recepcionar o rechazar esta derivación',
      );
    }
  }
}
