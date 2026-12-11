import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { buildPaginatedResult, PaginatedResult } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CatalogosRepository } from './catalogos.repository';
import {
  CreateAdministradoDto,
  QueryAdministradosDto,
  UpdateAdministradoDto,
} from './dto/administrado.dto';
import {
  CreateEtiquetaDto,
  CreateTipoDocumentoDto,
  QueryTiposDocumentoDto,
  UpdateTipoDocumentoDto,
} from './dto/catalogos.dto';
import {
  AdministradoResponse,
  CatalogosMapper,
  EtiquetaResponse,
  TipoDocumentoResponse,
} from './mappers/catalogos.mapper';

@Injectable()
export class CatalogosService {
  constructor(
    private readonly catalogosRepository: CatalogosRepository,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  // --- Administrados ---

  async listarAdministrados(
    query: QueryAdministradosDto,
  ): Promise<PaginatedResult<AdministradoResponse>> {
    const { items, total } = await this.catalogosRepository.findAdministradosPaginated(query);
    return buildPaginatedResult(
      items.map((item) => CatalogosMapper.toAdministradoResponse(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async obtenerAdministradoPorId(id: string): Promise<AdministradoResponse> {
    const record = await this.catalogosRepository.findAdministradoById(id);
    if (!record) {
      throw new NotFoundException(`Administrado con ID ${id} no encontrado`);
    }
    return CatalogosMapper.toAdministradoResponse(record);
  }

  async crearAdministrado(
    dto: CreateAdministradoDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<AdministradoResponse> {
    const existente = await this.catalogosRepository.findAdministradoByDoc(
      dto.tipoDocumento,
      dto.numeroDocumento,
    );
    if (existente) {
      throw new ConflictException(
        `Ya existe un administrado registrado con ${dto.tipoDocumento} '${dto.numeroDocumento}'`,
      );
    }

    const creado = await this.catalogosRepository.createAdministrado({
      tipoPersona: dto.tipoPersona,
      tipoDocumento: dto.tipoDocumento,
      numeroDocumento: dto.numeroDocumento,
      nombreRazonSocial: dto.nombreRazonSocial,
      telefono: dto.telefono ?? null,
      correo: dto.correo ?? null,
      direccion: dto.direccion ?? null,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'CREAR_ADMINISTRADO',
      entidadTipo: 'Administrado',
      entidadId: creado.id,
      detalleJson: {
        tipoDocumento: creado.tipoDocumento,
        numeroDocumento: creado.numeroDocumento,
        nombreRazonSocial: creado.nombreRazonSocial,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return CatalogosMapper.toAdministradoResponse(creado);
  }

  async actualizarAdministrado(
    id: string,
    dto: UpdateAdministradoDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<AdministradoResponse> {
    const actual = await this.catalogosRepository.findAdministradoById(id);
    if (!actual) {
      throw new NotFoundException(`Administrado con ID ${id} no encontrado`);
    }

    const nextTipo = dto.tipoDocumento ?? actual.tipoDocumento;
    const nextNum = dto.numeroDocumento ?? actual.numeroDocumento;

    if (nextTipo !== actual.tipoDocumento || nextNum !== actual.numeroDocumento) {
      const duplicado = await this.catalogosRepository.findAdministradoByDoc(nextTipo, nextNum);
      if (duplicado && duplicado.id !== id) {
        throw new ConflictException(
          `Ya existe otro administrado con ${nextTipo} '${nextNum}'`,
        );
      }
    }

    const actualizado = await this.catalogosRepository.updateAdministrado(id, {
      ...(dto.tipoPersona !== undefined ? { tipoPersona: dto.tipoPersona } : {}),
      ...(dto.tipoDocumento !== undefined ? { tipoDocumento: dto.tipoDocumento } : {}),
      ...(dto.numeroDocumento !== undefined ? { numeroDocumento: dto.numeroDocumento } : {}),
      ...(dto.nombreRazonSocial !== undefined
        ? { nombreRazonSocial: dto.nombreRazonSocial }
        : {}),
      ...(dto.telefono !== undefined ? { telefono: dto.telefono } : {}),
      ...(dto.correo !== undefined ? { correo: dto.correo } : {}),
      ...(dto.direccion !== undefined ? { direccion: dto.direccion } : {}),
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ACTUALIZAR_ADMINISTRADO',
      entidadTipo: 'Administrado',
      entidadId: actualizado.id,
      detalleJson: {
        tipoDocumento: actualizado.tipoDocumento,
        numeroDocumento: actualizado.numeroDocumento,
        nombreRazonSocial: actualizado.nombreRazonSocial,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return CatalogosMapper.toAdministradoResponse(actualizado);
  }

  // --- Tipos de Documento ---

  async listarTiposDocumento(query: QueryTiposDocumentoDto): Promise<TipoDocumentoResponse[]> {
    const items = await this.catalogosRepository.findTiposDocumento(query.activo);
    return items.map((item) => CatalogosMapper.toTipoDocumentoResponse(item));
  }

  async crearTipoDocumento(
    dto: CreateTipoDocumentoDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TipoDocumentoResponse> {
    const codigo = dto.codigo.trim().toUpperCase();
    const existente = await this.catalogosRepository.findTipoDocumentoByCodigo(codigo);
    if (existente) {
      throw new ConflictException(`Ya existe un tipo de documento con el código '${codigo}'`);
    }

    const creado = await this.catalogosRepository.createTipoDocumento({
      codigo,
      nombre: dto.nombre.trim(),
      requiereOcr: dto.requiereOcr ?? true,
      activo: dto.activo ?? true,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'CREAR_TIPO_DOCUMENTO',
      entidadTipo: 'TipoDocumento',
      entidadId: String(creado.id),
      detalleJson: { codigo: creado.codigo, nombre: creado.nombre },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return CatalogosMapper.toTipoDocumentoResponse(creado);
  }

  async actualizarTipoDocumento(
    id: number,
    dto: UpdateTipoDocumentoDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TipoDocumentoResponse> {
    const actual = await this.catalogosRepository.findTipoDocumentoById(id);
    if (!actual) {
      throw new NotFoundException(`Tipo de documento con ID ${id} no encontrado`);
    }

    let nextCodigo = actual.codigo;
    if (dto.codigo !== undefined) {
      nextCodigo = dto.codigo.trim().toUpperCase();
      if (nextCodigo !== actual.codigo) {
        const duplicado = await this.catalogosRepository.findTipoDocumentoByCodigo(nextCodigo);
        if (duplicado && duplicado.id !== id) {
          throw new ConflictException(`Ya existe otro tipo de documento con código '${nextCodigo}'`);
        }
      }
    }

    const actualizado = await this.catalogosRepository.updateTipoDocumento(id, {
      ...(dto.codigo !== undefined ? { codigo: nextCodigo } : {}),
      ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
      ...(dto.requiereOcr !== undefined ? { requiereOcr: dto.requiereOcr } : {}),
      ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ACTUALIZAR_TIPO_DOCUMENTO',
      entidadTipo: 'TipoDocumento',
      entidadId: String(actualizado.id),
      detalleJson: {
        codigo: actualizado.codigo,
        nombre: actualizado.nombre,
        requiereOcr: actualizado.requiereOcr,
        activo: actualizado.activo,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return CatalogosMapper.toTipoDocumentoResponse(actualizado);
  }

  // --- Etiquetas ---

  async listarEtiquetas(): Promise<EtiquetaResponse[]> {
    const items = await this.catalogosRepository.findEtiquetas();
    return items.map((item) => CatalogosMapper.toEtiquetaResponse(item));
  }

  async crearEtiqueta(
    dto: CreateEtiquetaDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<EtiquetaResponse> {
    const nombre = dto.nombre.trim();
    const existente = await this.catalogosRepository.findEtiquetaByNombre(nombre);
    if (existente) {
      throw new ConflictException(`Ya existe una etiqueta con el nombre '${nombre}'`);
    }

    const creada = await this.catalogosRepository.createEtiqueta({
      nombre,
      colorHex: (dto.colorHex ?? '#1E3A8A').toUpperCase(),
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'CREAR_ETIQUETA',
      entidadTipo: 'Etiqueta',
      entidadId: String(creada.id),
      detalleJson: { nombre: creada.nombre, colorHex: creada.colorHex },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return CatalogosMapper.toEtiquetaResponse(creada);
  }

  async eliminarEtiqueta(
    id: number,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ id: number; eliminada: boolean }> {
    const existente = await this.catalogosRepository.findEtiquetaById(id);
    if (!existente) {
      throw new NotFoundException(`Etiqueta con ID ${id} no encontrada`);
    }

    await this.catalogosRepository.deleteEtiqueta(id);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ELIMINAR_ETIQUETA',
      entidadTipo: 'Etiqueta',
      entidadId: String(id),
      detalleJson: { nombre: existente.nombre },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return { id, eliminada: true };
  }
}
