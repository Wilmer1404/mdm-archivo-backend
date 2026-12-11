import { Body, Controller, Get, Param, ParseIntPipe, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { extractRequestMeta } from '../../common/interfaces/request-meta.interface';
import { UpdateRolePermisosDto } from './dto/update-role-permisos.dto';
import { PermisoResponse, RoleResponse } from './mappers/roles.mapper';
import { RolesService } from './roles.service';

@ApiTags('Roles y Permisos')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('usuarios.ver')
  @ApiOperation({
    summary: 'Listar roles activos con sus permisos y conteo de usuarios asignados',
  })
  @ApiResponse({ status: 200, description: 'Listado de roles activos.' })
  async listarRoles(): Promise<RoleResponse[]> {
    return this.rolesService.listarRoles();
  }

  @Put(':id/permisos')
  @ApiOperation({
    summary: 'Reemplazar permisos asignados a un rol (exclusivo ADMIN)',
  })
  @ApiResponse({ status: 200, description: 'Permisos del rol actualizados correctamente.' })
  @ApiResponse({ status: 400, description: 'Permisos inválidos o intento de vaciar permisos esenciales de ADMIN.' })
  @ApiResponse({ status: 403, description: 'Operación exclusiva para el rol ADMIN.' })
  @ApiResponse({ status: 404, description: 'Rol no encontrado.' })
  async actualizarPermisos(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRolePermisosDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<RoleResponse> {
    return this.rolesService.actualizarPermisosRol(id, dto, actor, extractRequestMeta(request));
  }
}

@ApiTags('Roles y Permisos')
@ApiBearerAuth()
@Controller('permisos')
export class PermisosController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('usuarios.ver')
  @ApiOperation({
    summary: 'Listar todos los permisos del sistema ordenados por módulo y código',
  })
  @ApiResponse({ status: 200, description: 'Catálogo completo de permisos.' })
  async listarPermisos(): Promise<PermisoResponse[]> {
    return this.rolesService.listarPermisos();
  }
}
