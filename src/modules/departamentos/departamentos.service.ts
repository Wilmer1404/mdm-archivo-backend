import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { DepartamentosRepository } from './departamentos.repository';
import { CreateDepartamentoDto } from './dto/create-departamento.dto';
import { QueryDepartamentosDto } from './dto/query-departamentos.dto';
import { UpdateDepartamentoDto } from './dto/update-departamento.dto';
import {
  DepartamentoDetailResponse,
  DepartamentoNodo,
  DepartamentoResponse,
  DepartamentosMapper,
} from './mappers/departamentos.mapper';

@Injectable()
export class DepartamentosService {
  constructor(
    private readonly departamentosRepository: DepartamentosRepository,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async listar(query: QueryDepartamentosDto): Promise<DepartamentoResponse[]> {
    const departamentos = await this.departamentosRepository.findAll(query);
    return departamentos.map((depto) => DepartamentosMapper.toListResponse(depto));
  }

  async obtenerArbol(soloActivos: boolean = true): Promise<DepartamentoNodo[]> {
    const departamentos = await this.departamentosRepository.findAllForTree(soloActivos);
    return DepartamentosMapper.buildTree(departamentos);
  }

  async obtenerPorId(id: number): Promise<DepartamentoDetailResponse> {
    const depto = await this.departamentosRepository.findByIdDetail(id);
    if (!depto) {
      throw new NotFoundException(`Departamento con ID ${id} no encontrado`);
    }
    return DepartamentosMapper.toDetailResponse(depto);
  }

  async crear(
    dto: CreateDepartamentoDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DepartamentoResponse> {
    const siglaNormalizada = dto.sigla.trim().toUpperCase();
    const existente = await this.departamentosRepository.findBySigla(siglaNormalizada);
    if (existente) {
      throw new ConflictException(`Ya existe un departamento con la sigla '${siglaNormalizada}'`);
    }

    const padreId = dto.padreId ?? null;
    if (padreId !== null) {
      const padre = await this.departamentosRepository.findById(padreId);
      if (!padre) {
        throw new BadRequestException(`El departamento padre con ID ${padreId} no existe`);
      }
      if (!padre.activo) {
        throw new BadRequestException(
          `El departamento padre '${padre.sigla}' está inactivo y no puede recibir subáreas`,
        );
      }
    }

    const creado = await this.departamentosRepository.create({
      sigla: siglaNormalizada,
      nombre: dto.nombre.trim(),
      padreId,
      descripcion: dto.descripcion?.trim() ?? null,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: creado.id,
      accion: 'CREAR_DEPARTAMENTO',
      entidadTipo: 'Departamento',
      entidadId: String(creado.id),
      detalleJson: {
        sigla: creado.sigla,
        nombre: creado.nombre,
        padreId: creado.padreId,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return DepartamentosMapper.toListResponse(creado);
  }

  async actualizar(
    id: number,
    dto: UpdateDepartamentoDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DepartamentoResponse> {
    const actual = await this.departamentosRepository.findById(id);
    if (!actual) {
      throw new NotFoundException(`Departamento con ID ${id} no encontrado`);
    }

    let siglaFinal = actual.sigla;
    if (dto.sigla !== undefined) {
      siglaFinal = dto.sigla.trim().toUpperCase();
      if (siglaFinal !== actual.sigla) {
        const duplicado = await this.departamentosRepository.findBySigla(siglaFinal);
        if (duplicado && duplicado.id !== id) {
          throw new ConflictException(`Ya existe otro departamento con la sigla '${siglaFinal}'`);
        }
      }
    }

    if (dto.padreId !== undefined && dto.padreId !== null) {
      await this.validarCambioDePadre(id, dto.padreId);
    }

    if (dto.activo === false && actual.activo) {
      const hijosActivos = await this.departamentosRepository.countActiveChildren(id);
      if (hijosActivos > 0) {
        throw new ConflictException(
          `No se puede desactivar '${actual.sigla}' porque tiene ${hijosActivos} subdepartamento(s) activo(s)`,
        );
      }
    }

    const actualizado = await this.departamentosRepository.update(id, {
      ...(dto.sigla !== undefined ? { sigla: siglaFinal } : {}),
      ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
      ...(dto.padreId !== undefined ? { padreId: dto.padreId } : {}),
      ...(dto.descripcion !== undefined
        ? { descripcion: dto.descripcion === null ? null : dto.descripcion.trim() }
        : {}),
      ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actualizado.id,
      accion: 'ACTUALIZAR_DEPARTAMENTO',
      entidadTipo: 'Departamento',
      entidadId: String(actualizado.id),
      detalleJson: {
        antes: {
          sigla: actual.sigla,
          nombre: actual.nombre,
          padreId: actual.padreId,
          activo: actual.activo,
        },
        despues: {
          sigla: actualizado.sigla,
          nombre: actualizado.nombre,
          padreId: actualizado.padreId,
          activo: actualizado.activo,
        },
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return DepartamentosMapper.toListResponse(actualizado);
  }

  async desactivar(
    id: number,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DepartamentoResponse> {
    const actual = await this.departamentosRepository.findById(id);
    if (!actual) {
      throw new NotFoundException(`Departamento con ID ${id} no encontrado`);
    }

    const hijosActivos = await this.departamentosRepository.countActiveChildren(id);
    if (hijosActivos > 0) {
      throw new ConflictException(
        `No se puede desactivar el departamento '${actual.sigla}' porque posee ${hijosActivos} subdepartamento(s) activo(s)`,
      );
    }

    const desactivado = await this.departamentosRepository.update(id, {
      activo: false,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: desactivado.id,
      accion: 'DESACTIVAR_DEPARTAMENTO',
      entidadTipo: 'Departamento',
      entidadId: String(desactivado.id),
      detalleJson: {
        sigla: desactivado.sigla,
        nombre: desactivado.nombre,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return DepartamentosMapper.toListResponse(desactivado);
  }

  private async validarCambioDePadre(departamentoId: number, nuevoPadreId: number): Promise<void> {
    if (departamentoId === nuevoPadreId) {
      throw new BadRequestException('Un departamento no puede ser su propio padre');
    }

    const padre = await this.departamentosRepository.findById(nuevoPadreId);
    if (!padre) {
      throw new BadRequestException(`El departamento padre con ID ${nuevoPadreId} no existe`);
    }
    if (!padre.activo) {
      throw new BadRequestException(
        `El departamento padre '${padre.sigla}' está inactivo y no puede ser asignado`,
      );
    }

    const links = await this.departamentosRepository.findAllHierarchyLinks();
    const parentById = new Map<number, number | null>(
      links.map((item) => [item.id, item.padreId]),
    );

    const visited = new Set<number>();
    let currentParentId: number | null = nuevoPadreId;

    while (currentParentId !== null) {
      if (currentParentId === departamentoId) {
        throw new BadRequestException(
          'Asignación inválida: el departamento seleccionado como padre pertenece a la rama descendiente y generaría un ciclo jerárquico',
        );
      }
      if (visited.has(currentParentId)) {
        break;
      }
      visited.add(currentParentId);
      currentParentId = parentById.get(currentParentId) ?? null;
    }
  }
}
