import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { buildPaginatedResult, PaginatedResult } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CreateUsuarioDto, UsuarioDepartamentoInputDto } from './dto/create-usuario.dto';
import { QueryUsuariosDto } from './dto/query-usuarios.dto';
import { UpdateUsuarioDto } from './dto/update-usuario.dto';
import {
  UsuarioDetailResponse,
  UsuarioResponse,
  UsuariosMapper,
} from './mappers/usuarios.mapper';
import { UsuariosRepository } from './usuarios.repository';

@Injectable()
export class UsuariosService {
  constructor(
    private readonly usuariosRepository: UsuariosRepository,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async listar(query: QueryUsuariosDto): Promise<PaginatedResult<UsuarioResponse>> {
    const { items, total } = await this.usuariosRepository.findPaginated(query);
    const mapped = items.map((usuario) => UsuariosMapper.toResponse(usuario));
    return buildPaginatedResult(mapped, total, query.page, query.limit);
  }

  async obtenerPorId(id: string): Promise<UsuarioDetailResponse> {
    const usuario = await this.usuariosRepository.findByIdActiveRecord(id);
    if (!usuario) {
      throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    }

    const sesionesActivasCount = await this.usuariosRepository.countSesionesActivas(usuario.id);
    return UsuariosMapper.toDetailResponse(usuario, sesionesActivasCount);
  }

  async crear(
    dto: CreateUsuarioDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<UsuarioResponse> {
    const dniLimpio = dto.dni.trim();
    const correoLimpio = dto.correo.trim().toLowerCase();

    const [porDni, porCorreo] = await Promise.all([
      this.usuariosRepository.findByDni(dniLimpio),
      this.usuariosRepository.findByCorreo(correoLimpio),
    ]);

    if (porDni) {
      throw new ConflictException(`Ya existe un usuario registrado con el DNI '${dniLimpio}'`);
    }
    if (porCorreo) {
      throw new ConflictException(`Ya existe un usuario registrado con el correo '${correoLimpio}'`);
    }

    await this.validarRolActivo(dto.rolId);
    const departamentosNormalizados = await this.validarDepartamentos(dto.departamentos);

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const creado = await this.usuariosRepository.createWithDepartamentos({
      dni: dniLimpio,
      nombres: dto.nombres.trim(),
      apellidos: dto.apellidos.trim(),
      correo: correoLimpio,
      passwordHash,
      rolId: dto.rolId,
      cargo: dto.cargo?.trim() ?? null,
      activo: dto.activo ?? true,
      departamentos: departamentosNormalizados,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: departamentosNormalizados[0]?.departamentoId ?? actor.departamentos[0]?.id ?? null,
      accion: 'CREAR_USUARIO',
      entidadTipo: 'Usuario',
      entidadId: creado.id,
      detalleJson: {
        dni: creado.dni,
        correo: creado.correo,
        rolCodigo: creado.rol.codigo,
        departamentos: creado.departamentos.map((ud) => ({
          id: ud.departamento.id,
          sigla: ud.departamento.sigla,
          esJefeArea: ud.esJefeArea,
        })),
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return UsuariosMapper.toResponse(creado);
  }

  async actualizar(
    id: string,
    dto: UpdateUsuarioDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<UsuarioResponse> {
    const actual = await this.usuariosRepository.findByIdActiveRecord(id);
    if (!actual) {
      throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    }

    if (dto.dni !== undefined) {
      const nuevoDni = dto.dni.trim();
      if (nuevoDni !== actual.dni) {
        const duplicado = await this.usuariosRepository.findByDni(nuevoDni);
        if (duplicado && duplicado.id !== id) {
          throw new ConflictException(`Ya existe otro usuario con el DNI '${nuevoDni}'`);
        }
      }
    }

    if (dto.correo !== undefined) {
      const nuevoCorreo = dto.correo.trim().toLowerCase();
      if (nuevoCorreo !== actual.correo) {
        const duplicado = await this.usuariosRepository.findByCorreo(nuevoCorreo);
        if (duplicado && duplicado.id !== id) {
          throw new ConflictException(`Ya existe otro usuario con el correo '${nuevoCorreo}'`);
        }
      }
    }

    if (dto.rolId !== undefined) {
      await this.validarRolActivo(dto.rolId);
    }

    let departamentosNormalizados:
      | { departamentoId: number; esJefeArea: boolean }[]
      | undefined;
    if (dto.departamentos !== undefined) {
      departamentosNormalizados = await this.validarDepartamentos(dto.departamentos);
    }

    let passwordHash: string | undefined;
    if (dto.password !== undefined) {
      passwordHash = await argon2.hash(dto.password, {
        type: argon2.argon2id,
      });
    }

    const revocarSesiones = dto.activo === false;

    const { usuario: actualizado, sesionesRevocadas } =
      await this.usuariosRepository.updateWithDepartamentos(id, {
        ...(dto.dni !== undefined ? { dni: dto.dni.trim() } : {}),
        ...(dto.nombres !== undefined ? { nombres: dto.nombres.trim() } : {}),
        ...(dto.apellidos !== undefined ? { apellidos: dto.apellidos.trim() } : {}),
        ...(dto.correo !== undefined ? { correo: dto.correo.trim().toLowerCase() } : {}),
        ...(passwordHash !== undefined ? { passwordHash } : {}),
        ...(dto.rolId !== undefined ? { rolId: dto.rolId } : {}),
        ...(dto.cargo !== undefined
          ? { cargo: dto.cargo === null ? null : dto.cargo.trim() }
          : {}),
        ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
        ...(departamentosNormalizados !== undefined
          ? { departamentos: departamentosNormalizados }
          : {}),
        revocarSesiones,
      });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ACTUALIZAR_USUARIO',
      entidadTipo: 'Usuario',
      entidadId: actualizado.id,
      detalleJson: {
        dni: actualizado.dni,
        rolCodigo: actualizado.rol.codigo,
        activo: actualizado.activo,
        passwordActualizado: passwordHash !== undefined,
        departamentosSincronizados: departamentosNormalizados !== undefined,
        sesionesRevocadas,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return UsuariosMapper.toResponse(actualizado);
  }

  async eliminar(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ id: string; eliminado: boolean; sesionesRevocadas: number }> {
    if (id === actor.id) {
      throw new BadRequestException('No está permitido eliminar su propia cuenta de usuario');
    }

    const actual = await this.usuariosRepository.findByIdActiveRecord(id);
    if (!actual) {
      throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    }

    const { sesionesRevocadas } = await this.usuariosRepository.softDeleteAndRevokeSesiones(id);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ELIMINAR_USUARIO',
      entidadTipo: 'Usuario',
      entidadId: actual.id,
      detalleJson: {
        dni: actual.dni,
        correo: actual.correo,
        sesionesRevocadas,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      id: actual.id,
      eliminado: true,
      sesionesRevocadas,
    };
  }

  async revocarSesiones(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ usuarioId: string; sesionesRevocadas: number }> {
    const actual = await this.usuariosRepository.findByIdActiveRecord(id);
    if (!actual) {
      throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    }

    const sesionesRevocadas = await this.usuariosRepository.revokeAllSesiones(id);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'REVOCAR_SESIONES_USUARIO',
      entidadTipo: 'Usuario',
      entidadId: actual.id,
      detalleJson: {
        dni: actual.dni,
        sesionesRevocadas,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      usuarioId: actual.id,
      sesionesRevocadas,
    };
  }

  private async validarRolActivo(rolId: number): Promise<void> {
    const rol = await this.usuariosRepository.findRoleById(rolId);
    if (!rol || !rol.activo) {
      throw new BadRequestException(`El rol con ID ${rolId} no existe o está inactivo`);
    }
  }

  private async validarDepartamentos(
    departamentos: UsuarioDepartamentoInputDto[],
  ): Promise<{ departamentoId: number; esJefeArea: boolean }[]> {
    const ids = departamentos.map((d) => d.departamentoId);
    const uniqueIds = new Set(ids);

    if (uniqueIds.size !== ids.length) {
      throw new BadRequestException(
        'La lista de departamentos contiene IDs duplicados para el mismo usuario',
      );
    }

    if (ids.length === 0) {
      return [];
    }

    const existentes = await this.usuariosRepository.findDepartamentosByIds(ids);
    const existentesMap = new Map(existentes.map((depto) => [depto.id, depto]));

    for (const deptoId of ids) {
      const depto = existentesMap.get(deptoId);
      if (!depto) {
        throw new BadRequestException(`El departamento con ID ${deptoId} no existe`);
      }
      if (!depto.activo) {
        throw new BadRequestException(
          `El departamento '${depto.sigla}' está inactivo y no puede ser asignado`,
        );
      }
    }

    return departamentos.map((d) => ({
      departamentoId: d.departamentoId,
      esJefeArea: d.esJefeArea ?? false,
    }));
  }
}
