import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EstadoExpediente,
  NivelConfidencialidad,
  PrioridadExpediente,
  Prisma,
  TipoVinculoDepartamento,
} from '@prisma/client';
import { buildPaginatedResult, PaginatedResult } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AccessControlService } from '../../common/security/access-control.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  AsignarDepartamentoExpedienteDto,
  CreateExpedienteDto,
  ExpedienteDepartamentoInputDto,
  QueryExpedientesDto,
  UpdateExpedienteDto,
} from './dto/expediente.dto';
import { ExpedientesRepository } from './expedientes.repository';
import {
  ExpedienteDetailResponse,
  ExpedienteListItemResponse,
  ExpedientesMapper,
  ExpedientesResumenKpiResponse,
} from './mappers/expedientes.mapper';

@Injectable()
export class ExpedientesService {
  constructor(
    private readonly expedientesRepository: ExpedientesRepository,
    private readonly accessControlService: AccessControlService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async obtenerResumenKpi(actor: AuthenticatedUser): Promise<ExpedientesResumenKpiResponse> {
    const visibilityWhere = this.accessControlService.buildExpedienteVisibilityWhere(actor);
    const metrics = await this.expedientesRepository.getKpiMetrics(visibilityWhere);

    const porcentajeAvanceLotes =
      metrics.loteTotalEstimado > 0
        ? Math.min(
            100,
            Math.round((metrics.loteTotalProcesado / metrics.loteTotalEstimado) * 10000) / 100,
          )
        : metrics.loteTotalProcesado > 0
          ? 100
          : 0;

    return {
      totalExpedientesActivos: metrics.totalExpedientesActivos,
      totalDocumentos: metrics.totalDocumentos,
      documentosIndexados: metrics.documentosIndexados,
      documentosPendientesOProcesando: metrics.documentosPendientesOProcesando,
      documentosErrorOcr: metrics.documentosErrorOcr,
      porcentajeAvanceLotes,
    };
  }

  async listar(
    query: QueryExpedientesDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedResult<ExpedienteListItemResponse>> {
    const visibilityWhere = this.accessControlService.buildExpedienteVisibilityWhere(actor);
    const { items, total } = await this.expedientesRepository.findPaginated(query, visibilityWhere);
    return buildPaginatedResult(
      items.map((item) => ExpedientesMapper.toListItem(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async obtenerPorId(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ExpedienteDetailResponse> {
    await this.accessControlService.assertExpedienteAccess(actor, id, 'READ');

    const record = await this.expedientesRepository.findByIdDetail(id);
    if (!record) {
      throw new NotFoundException(`Expediente con ID ${id} no encontrado`);
    }

    return ExpedientesMapper.toDetailResponse(record, (docDeptos) =>
      this.accessControlService.canReadDocumentoFromLoaded(actor, docDeptos),
    );
  }

  async crear(
    dto: CreateExpedienteDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ExpedienteListItemResponse> {
    const anio = dto.anio ?? new Date().getFullYear();

    if (dto.administradoId) {
      const exists = await this.expedientesRepository.existsAdministrado(dto.administradoId);
      if (!exists) {
        throw new BadRequestException(`El administrado con ID ${dto.administradoId} no existe`);
      }
    }

    if (dto.loteId) {
      const exists = await this.expedientesRepository.existsLote(dto.loteId);
      if (!exists) {
        throw new BadRequestException(`El lote con ID ${dto.loteId} no existe`);
      }
    }

    const departamentosInput = this.resolverDepartamentosIniciales(dto.departamentos, actor);
    await this.validarDepartamentosActivos(departamentosInput.map((d) => d.departamentoId));

    const etiquetasIds = dto.etiquetasIds ?? [];
    await this.validarEtiquetasExistentes(etiquetasIds);

    if (dto.codigoExpediente) {
      const codigo = dto.codigoExpediente.trim().toUpperCase();
      const duplicado = await this.expedientesRepository.findByCodigo(codigo);
      if (duplicado) {
        throw new ConflictException(`Ya existe un expediente con el código '${codigo}'`);
      }

      const creado = await this.expedientesRepository.createWithRelations({
        codigoExpediente: codigo,
        anio,
        asunto: dto.asunto,
        descripcion: dto.descripcion ?? null,
        administradoId: dto.administradoId ?? null,
        loteId: dto.loteId ?? null,
        prioridad: dto.prioridad ?? PrioridadExpediente.NORMAL,
        estado: dto.estado ?? EstadoExpediente.REGISTRADO,
        nivelConfidencialidad: dto.nivelConfidencialidad ?? NivelConfidencialidad.INTERNO,
        foliosTotales: dto.foliosTotales ?? 0,
        fechaDocumentoOrigen: dto.fechaDocumentoOrigen ? new Date(dto.fechaDocumentoOrigen) : null,
        registradoPorId: actor.id,
        departamentos: departamentosInput,
        etiquetasIds,
      });

      await this.auditarCreacion(creado, actor, meta);
      return ExpedientesMapper.toListItem(creado);
    }

    // Autogeneración segura con reintentos ante colisión de concurrencia (P2002)
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const codigoAuto = await this.generarSiguienteCodigo(anio, attempt);
      try {
        const creado = await this.expedientesRepository.createWithRelations({
          codigoExpediente: codigoAuto,
          anio,
          asunto: dto.asunto,
          descripcion: dto.descripcion ?? null,
          administradoId: dto.administradoId ?? null,
          loteId: dto.loteId ?? null,
          prioridad: dto.prioridad ?? PrioridadExpediente.NORMAL,
          estado: dto.estado ?? EstadoExpediente.REGISTRADO,
          nivelConfidencialidad: dto.nivelConfidencialidad ?? NivelConfidencialidad.INTERNO,
          foliosTotales: dto.foliosTotales ?? 0,
          fechaDocumentoOrigen: dto.fechaDocumentoOrigen
            ? new Date(dto.fechaDocumentoOrigen)
            : null,
          registradoPorId: actor.id,
          departamentos: departamentosInput,
          etiquetasIds,
        });

        await this.auditarCreacion(creado, actor, meta);
        return ExpedientesMapper.toListItem(creado);
      } catch (error: unknown) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002' &&
          attempt < 4
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException('No se pudo generar un código correlativo único para el expediente');
  }

  async actualizar(
    id: string,
    dto: UpdateExpedienteDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ExpedienteListItemResponse> {
    await this.accessControlService.assertExpedienteAccess(actor, id, 'WRITE');

    if (dto.administradoId !== undefined && dto.administradoId !== null) {
      const exists = await this.expedientesRepository.existsAdministrado(dto.administradoId);
      if (!exists) {
        throw new BadRequestException(`El administrado con ID ${dto.administradoId} no existe`);
      }
    }

    if (dto.loteId !== undefined && dto.loteId !== null) {
      const exists = await this.expedientesRepository.existsLote(dto.loteId);
      if (!exists) {
        throw new BadRequestException(`El lote con ID ${dto.loteId} no existe`);
      }
    }

    if (dto.etiquetasIds !== undefined) {
      await this.validarEtiquetasExistentes(dto.etiquetasIds);
    }

    const actualizado = await this.expedientesRepository.updateWithEtiquetas(
      id,
      {
        ...(dto.asunto !== undefined ? { asunto: dto.asunto } : {}),
        ...(dto.descripcion !== undefined ? { descripcion: dto.descripcion } : {}),
        ...(dto.administradoId !== undefined ? { administradoId: dto.administradoId } : {}),
        ...(dto.loteId !== undefined ? { loteId: dto.loteId } : {}),
        ...(dto.prioridad !== undefined ? { prioridad: dto.prioridad } : {}),
        ...(dto.estado !== undefined ? { estado: dto.estado } : {}),
        ...(dto.nivelConfidencialidad !== undefined
          ? { nivelConfidencialidad: dto.nivelConfidencialidad }
          : {}),
        ...(dto.foliosTotales !== undefined ? { foliosTotales: dto.foliosTotales } : {}),
        ...(dto.fechaDocumentoOrigen !== undefined
          ? {
              fechaDocumentoOrigen: dto.fechaDocumentoOrigen
                ? new Date(dto.fechaDocumentoOrigen)
                : null,
            }
          : {}),
        actualizadoPorId: actor.id,
      },
      dto.etiquetasIds,
    );

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ACTUALIZAR_EXPEDIENTE',
      entidadTipo: 'Expediente',
      entidadId: actualizado.id,
      detalleJson: {
        codigoExpediente: actualizado.codigoExpediente,
        estado: actualizado.estado,
        prioridad: actualizado.prioridad,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return ExpedientesMapper.toListItem(actualizado);
  }

  async eliminar(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ id: string; eliminado: boolean }> {
    await this.accessControlService.assertExpedienteAccess(actor, id, 'WRITE');

    await this.expedientesRepository.softDelete(id, actor.id);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ELIMINAR_EXPEDIENTE',
      entidadTipo: 'Expediente',
      entidadId: id,
      detalleJson: { estado: EstadoExpediente.ANULADO },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return { id, eliminado: true };
  }

  async asignarDepartamento(
    expedienteId: string,
    dto: AsignarDepartamentoExpedienteDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ExpedienteListItemResponse> {
    await this.accessControlService.assertExpedienteAccess(actor, expedienteId, 'WRITE');
    await this.validarDepartamentosActivos([dto.departamentoId]);

    const puedeEditar =
      dto.puedeEditar !== undefined
        ? dto.puedeEditar
        : dto.tipoVinculo === TipoVinculoDepartamento.PROPIETARIO;

    const actualizado = await this.expedientesRepository.upsertDepartamentoLink({
      expedienteId,
      departamentoId: dto.departamentoId,
      tipoVinculo: dto.tipoVinculo,
      puedeEditar,
      asignadoPorId: actor.id,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: dto.departamentoId,
      accion: 'ASIGNAR_DEPARTAMENTO_EXPEDIENTE',
      entidadTipo: 'Expediente',
      entidadId: expedienteId,
      detalleJson: {
        departamentoId: dto.departamentoId,
        tipoVinculo: dto.tipoVinculo,
        puedeEditar,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return ExpedientesMapper.toListItem(actualizado);
  }

  async removerDepartamento(
    expedienteId: string,
    departamentoId: number,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ expedienteId: string; departamentoId: number; removido: boolean }> {
    await this.accessControlService.assertExpedienteAccess(actor, expedienteId, 'WRITE');

    const links = await this.expedientesRepository.findExpedienteDepartamentos(expedienteId);
    const target = links.find((link) => link.departamentoId === departamentoId);

    if (!target) {
      throw new NotFoundException(
        `El departamento ${departamentoId} no está vinculado al expediente ${expedienteId}`,
      );
    }

    if (links.length <= 1) {
      throw new BadRequestException(
        'No se puede retirar el único departamento asignado al expediente',
      );
    }

    const remaining = links.filter((link) => link.departamentoId !== departamentoId);
    const hasRemainingOwner = remaining.some(
      (link) => link.tipoVinculo === TipoVinculoDepartamento.PROPIETARIO,
    );

    if (target.tipoVinculo === TipoVinculoDepartamento.PROPIETARIO && !hasRemainingOwner) {
      throw new BadRequestException(
        'No se puede retirar al único departamento PROPIETARIO del expediente. Asigne otro propietario primero.',
      );
    }

    await this.expedientesRepository.deleteDepartamentoLink(expedienteId, departamentoId);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId,
      accion: 'REMOVER_DEPARTAMENTO_EXPEDIENTE',
      entidadTipo: 'Expediente',
      entidadId: expedienteId,
      detalleJson: {
        departamentoIdRemovido: departamentoId,
        tipoVinculoAnterior: target.tipoVinculo,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      expedienteId,
      departamentoId,
      removido: true,
    };
  }

  private resolverDepartamentosIniciales(
    departamentos: ExpedienteDepartamentoInputDto[] | undefined,
    actor: AuthenticatedUser,
  ): { departamentoId: number; tipoVinculo: TipoVinculoDepartamento; puedeEditar: boolean }[] {
    if (!departamentos || departamentos.length === 0) {
      const primerDepto = actor.departamentos[0];
      if (!primerDepto) {
        throw new BadRequestException(
          'Debe especificar al menos un departamento vinculado para el expediente',
        );
      }
      return [
        {
          departamentoId: primerDepto.id,
          tipoVinculo: TipoVinculoDepartamento.PROPIETARIO,
          puedeEditar: true,
        },
      ];
    }

    const ids = departamentos.map((d) => d.departamentoId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('La lista de departamentos contiene IDs duplicados');
    }

    return departamentos.map((d) => ({
      departamentoId: d.departamentoId,
      tipoVinculo: d.tipoVinculo,
      puedeEditar:
        d.puedeEditar !== undefined
          ? d.puedeEditar
          : d.tipoVinculo === TipoVinculoDepartamento.PROPIETARIO,
    }));
  }

  private async validarDepartamentosActivos(ids: number[]): Promise<void> {
    const encontrados = await this.expedientesRepository.findDepartamentosByIds(ids);
    const map = new Map(encontrados.map((d) => [d.id, d]));

    for (const id of ids) {
      const depto = map.get(id);
      if (!depto) {
        throw new BadRequestException(`El departamento con ID ${id} no existe`);
      }
      if (!depto.activo) {
        throw new BadRequestException(
          `El departamento '${depto.sigla}' está inactivo y no puede vincularse`,
        );
      }
    }
  }

  private async validarEtiquetasExistentes(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    const encontradas = await this.expedientesRepository.findEtiquetasByIds(ids);
    if (encontradas.length !== ids.length) {
      const set = new Set(encontradas.map((e) => e.id));
      const faltantes = ids.filter((id) => !set.has(id));
      throw new BadRequestException(`Las etiquetas con IDs ${faltantes.join(', ')} no existen`);
    }
  }

  private async generarSiguienteCodigo(anio: number, offset: number): Promise<string> {
    const latest = await this.expedientesRepository.findLatestAutoCodigoForYear(anio);
    let nextSeq = 1;

    if (latest) {
      const match = /^EXP-\d{4}-(\d+)-MDM$/.exec(latest);
      if (match) {
        nextSeq = Number(match[1]) + 1;
      }
    }

    const padded = String(nextSeq + offset).padStart(6, '0');
    return `EXP-${anio}-${padded}-MDM`;
  }

  private async auditarCreacion(
    creado: { id: string; codigoExpediente: string; anio: number; departamentos: { departamentoId: number }[] },
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<void> {
    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: creado.departamentos[0]?.departamentoId ?? actor.departamentos[0]?.id ?? null,
      accion: 'CREAR_EXPEDIENTE',
      entidadTipo: 'Expediente',
      entidadId: creado.id,
      detalleJson: {
        codigoExpediente: creado.codigoExpediente,
        anio: creado.anio,
        departamentosIds: creado.departamentos.map((d) => d.departamentoId),
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });
  }
}
