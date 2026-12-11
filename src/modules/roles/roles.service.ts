import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { UpdateRolePermisosDto } from './dto/update-role-permisos.dto';
import { PermisoResponse, RoleResponse, RolesMapper } from './mappers/roles.mapper';
import { RolesRepository } from './roles.repository';

const ADMIN_ESSENTIAL_PERMISSIONS: readonly string[] = [
  'usuarios.ver',
  'usuarios.crear',
  'usuarios.editar',
  'usuarios.desactivar',
  'departamentos.ver',
  'departamentos.crear',
  'departamentos.editar',
  'auditoria.ver',
];

@Injectable()
export class RolesService {
  constructor(
    private readonly rolesRepository: RolesRepository,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async listarRoles(): Promise<RoleResponse[]> {
    const roles = await this.rolesRepository.findAllActiveRoles();
    return roles.map((role) => RolesMapper.toRoleResponse(role));
  }

  async listarPermisos(): Promise<PermisoResponse[]> {
    const permisos = await this.rolesRepository.findAllPermisos();
    return permisos.map((permiso) => RolesMapper.toPermisoResponse(permiso));
  }

  async actualizarPermisosRol(
    rolId: number,
    dto: UpdateRolePermisosDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<RoleResponse> {
    if (actor.rolCodigo !== 'ADMIN') {
      throw new ForbiddenException('Solo el rol ADMIN puede modificar los permisos de los roles');
    }

    const rolExistente = await this.rolesRepository.findRoleById(rolId);
    if (!rolExistente) {
      throw new NotFoundException(`Rol con ID ${rolId} no encontrado`);
    }

    const permisosEncontrados = await this.rolesRepository.findPermisosByIds(dto.permisoIds);
    if (permisosEncontrados.length !== dto.permisoIds.length) {
      const encontradosSet = new Set(permisosEncontrados.map((p) => p.id));
      const invalidos = dto.permisoIds.filter((id) => !encontradosSet.has(id));
      throw new BadRequestException(
        `Los siguientes IDs de permisos no existen: ${invalidos.join(', ')}`,
      );
    }

    if (rolExistente.codigo === 'ADMIN') {
      const nuevosCodigos = new Set(permisosEncontrados.map((p) => p.codigo));
      const faltantes = ADMIN_ESSENTIAL_PERMISSIONS.filter((code) => !nuevosCodigos.has(code));
      if (faltantes.length > 0) {
        throw new BadRequestException(
          `El rol ADMIN no puede perder permisos administrativos esenciales: ${faltantes.join(', ')}`,
        );
      }
    }

    const permisosAnteriores = rolExistente.permisos.map((rp) => rp.permiso.codigo);
    const rolActualizado = await this.rolesRepository.replaceRolePermisos(rolId, dto.permisoIds);
    const permisosNuevos = rolActualizado.permisos.map((rp) => rp.permiso.codigo);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ACTUALIZAR_PERMISOS_ROL',
      entidadTipo: 'Role',
      entidadId: String(rolActualizado.id),
      detalleJson: {
        rolCodigo: rolActualizado.codigo,
        permisosAnteriores,
        permisosNuevos,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return RolesMapper.toRoleResponse(rolActualizado);
  }
}
