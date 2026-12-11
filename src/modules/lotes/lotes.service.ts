import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoLote } from '@prisma/client';
import { buildPaginatedResult, PaginatedResult } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CreateLoteDto, QueryLotesDto, UpdateLoteDto } from './dto/lote.dto';
import { LotesRepository } from './lotes.repository';
import {
  LoteDetailResponse,
  LoteResponse,
  LotesMapper,
  ResumenCampanaAnio,
  ResumenCampanaResponse,
} from './mappers/lotes.mapper';

@Injectable()
export class LotesService {
  constructor(
    private readonly lotesRepository: LotesRepository,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async obtenerResumenCampana(): Promise<ResumenCampanaResponse> {
    const rows = await this.lotesRepository.findAllSummaryRows();

    let lotesAbiertos = 0;
    let lotesEnProceso = 0;
    let lotesCerrados = 0;
    let lotesVerificados = 0;
    let totalEstimado = 0;
    let totalProcesado = 0;

    const porAnioMap = new Map<
      number,
      {
        totalLotes: number;
        lotesCerradosOVerificados: number;
        totalEstimado: number;
        totalProcesado: number;
      }
    >();

    for (const row of rows) {
      totalEstimado += row.totalEstimado;
      totalProcesado += row.totalProcesado;

      if (row.estado === EstadoLote.ABIERTO) lotesAbiertos += 1;
      else if (row.estado === EstadoLote.EN_PROCESO) lotesEnProceso += 1;
      else if (row.estado === EstadoLote.CERRADO) lotesCerrados += 1;
      else if (row.estado === EstadoLote.VERIFICADO) lotesVerificados += 1;

      const isDone = row.estado === EstadoLote.CERRADO || row.estado === EstadoLote.VERIFICADO;
      const bucket = porAnioMap.get(row.anioDocumental) ?? {
        totalLotes: 0,
        lotesCerradosOVerificados: 0,
        totalEstimado: 0,
        totalProcesado: 0,
      };
      bucket.totalLotes += 1;
      if (isDone) bucket.lotesCerradosOVerificados += 1;
      bucket.totalEstimado += row.totalEstimado;
      bucket.totalProcesado += row.totalProcesado;
      porAnioMap.set(row.anioDocumental, bucket);
    }

    const porAnio: ResumenCampanaAnio[] = Array.from(porAnioMap.entries())
      .sort(([a], [b]) => b - a)
      .map(([anioDocumental, data]) => ({
        anioDocumental,
        totalLotes: data.totalLotes,
        lotesCerradosOVerificados: data.lotesCerradosOVerificados,
        totalEstimado: data.totalEstimado,
        totalProcesado: data.totalProcesado,
        porcentajeAvance: LotesMapper.calcPercentage(data.totalProcesado, data.totalEstimado),
      }));

    return {
      totalLotes: rows.length,
      lotesAbiertos,
      lotesEnProceso,
      lotesCerrados,
      lotesVerificados,
      lotesCerradosOVerificados: lotesCerrados + lotesVerificados,
      totalEstimado,
      totalProcesado,
      porcentajeGlobal: LotesMapper.calcPercentage(totalProcesado, totalEstimado),
      porAnio,
    };
  }

  async listar(query: QueryLotesDto): Promise<PaginatedResult<LoteResponse>> {
    const { items, total } = await this.lotesRepository.findPaginated(query);
    return buildPaginatedResult(
      items.map((item) => LotesMapper.toResponse(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async obtenerPorId(id: string): Promise<LoteDetailResponse> {
    const lote = await this.lotesRepository.findByIdDetail(id);
    if (!lote) {
      throw new NotFoundException(`Lote de digitalización con ID ${id} no encontrado`);
    }
    return LotesMapper.toDetailResponse(lote);
  }

  async crear(
    dto: CreateLoteDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<LoteResponse> {
    const codigoLote = dto.codigoLote.trim().toUpperCase();
    const existente = await this.lotesRepository.findByCodigo(codigoLote);
    if (existente) {
      throw new ConflictException(`Ya existe un lote con el código '${codigoLote}'`);
    }

    const departamentoId = dto.departamentoId ?? null;
    if (departamentoId !== null) {
      const deptoOk = await this.lotesRepository.existsDepartamentoActivo(departamentoId);
      if (!deptoOk) {
        throw new BadRequestException(
          `El departamento con ID ${departamentoId} no existe o está inactivo`,
        );
      }
    }

    const responsableId = dto.responsableId ?? actor.id;
    if (dto.responsableId && dto.responsableId !== actor.id) {
      const userOk = await this.lotesRepository.existsUsuarioActivo(responsableId);
      if (!userOk) {
        throw new BadRequestException(
          `El usuario responsable con ID ${responsableId} no existe o está inactivo`,
        );
      }
    }

    const creado = await this.lotesRepository.create({
      codigoLote,
      anioDocumental: dto.anioDocumental,
      departamentoId,
      ubicacionFisica: dto.ubicacionFisica ?? null,
      totalEstimado: dto.totalEstimado ?? 0,
      responsableId,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: creado.departamentoId ?? actor.departamentos[0]?.id ?? null,
      accion: 'CREAR_LOTE',
      entidadTipo: 'LoteDigitalizacion',
      entidadId: creado.id,
      detalleJson: {
        codigoLote: creado.codigoLote,
        anioDocumental: creado.anioDocumental,
        totalEstimado: creado.totalEstimado,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return LotesMapper.toResponse(creado);
  }

  async actualizar(
    id: string,
    dto: UpdateLoteDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<LoteResponse> {
    const actual = await this.lotesRepository.findById(id);
    if (!actual) {
      throw new NotFoundException(`Lote de digitalización con ID ${id} no encontrado`);
    }

    if (
      dto.estado === EstadoLote.VERIFICADO &&
      actor.rolCodigo !== 'ADMIN' &&
      !actor.permisos.includes('lotes.verificar')
    ) {
      throw new ForbiddenException('No cuenta con el permiso lotes.verificar para verificar lotes');
    }

    if (dto.departamentoId !== undefined && dto.departamentoId !== null) {
      const deptoOk = await this.lotesRepository.existsDepartamentoActivo(dto.departamentoId);
      if (!deptoOk) {
        throw new BadRequestException(
          `El departamento con ID ${dto.departamentoId} no existe o está inactivo`,
        );
      }
    }

    if (dto.responsableId !== undefined) {
      const userOk = await this.lotesRepository.existsUsuarioActivo(dto.responsableId);
      if (!userOk) {
        throw new BadRequestException(
          `El usuario responsable con ID ${dto.responsableId} no existe o está inactivo`,
        );
      }
    }

    let cerradoEn: Date | null | undefined;
    if (dto.estado !== undefined) {
      if (dto.estado === EstadoLote.CERRADO || dto.estado === EstadoLote.VERIFICADO) {
        cerradoEn = actual.cerradoEn ?? new Date();
      } else {
        cerradoEn = null;
      }
    }

    const actualizado = await this.lotesRepository.update(id, {
      ...(dto.ubicacionFisica !== undefined ? { ubicacionFisica: dto.ubicacionFisica } : {}),
      ...(dto.totalEstimado !== undefined ? { totalEstimado: dto.totalEstimado } : {}),
      ...(dto.totalProcesado !== undefined ? { totalProcesado: dto.totalProcesado } : {}),
      ...(dto.departamentoId !== undefined ? { departamentoId: dto.departamentoId } : {}),
      ...(dto.responsableId !== undefined ? { responsableId: dto.responsableId } : {}),
      ...(dto.estado !== undefined ? { estado: dto.estado } : {}),
      ...(cerradoEn !== undefined ? { cerradoEn } : {}),
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actualizado.departamentoId ?? actor.departamentos[0]?.id ?? null,
      accion: 'ACTUALIZAR_LOTE',
      entidadTipo: 'LoteDigitalizacion',
      entidadId: actualizado.id,
      detalleJson: {
        codigoLote: actualizado.codigoLote,
        estadoAnterior: actual.estado,
        estadoNuevo: actualizado.estado,
        totalEstimado: actualizado.totalEstimado,
        totalProcesado: actualizado.totalProcesado,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return LotesMapper.toResponse(actualizado);
  }
}
