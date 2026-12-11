import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { PaginatedResult } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { extractRequestMeta } from '../../common/interfaces/request-meta.interface';
import { CreateUsuarioDto } from './dto/create-usuario.dto';
import { QueryUsuariosDto } from './dto/query-usuarios.dto';
import { UpdateUsuarioDto } from './dto/update-usuario.dto';
import { UsuarioDetailResponse, UsuarioResponse } from './mappers/usuarios.mapper';
import { UsuariosService } from './usuarios.service';

@ApiTags('Usuarios')
@ApiBearerAuth()
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get()
  @RequirePermissions('usuarios.ver')
  @ApiOperation({
    summary: 'Listar usuarios paginados con filtros por búsqueda, rol, departamento y estado',
  })
  @ApiResponse({ status: 200, description: 'Listado paginado de usuarios sin passwordHash.' })
  async listar(@Query() query: QueryUsuariosDto): Promise<PaginatedResult<UsuarioResponse>> {
    return this.usuariosService.listar(query);
  }

  @Get(':id')
  @RequirePermissions('usuarios.ver')
  @ApiOperation({
    summary: 'Obtener detalle completo de un usuario y conteo de sesiones activas',
  })
  @ApiResponse({ status: 200, description: 'Detalle del usuario.' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado.' })
  async obtenerPorId(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UsuarioDetailResponse> {
    return this.usuariosService.obtenerPorId(id);
  }

  @Post()
  @RequirePermissions('usuarios.crear')
  @ApiOperation({
    summary: 'Crear nuevo usuario con asignación transaccional de departamentos',
  })
  @ApiResponse({ status: 201, description: 'Usuario creado correctamente.' })
  @ApiResponse({ status: 400, description: 'Datos, rol o departamentos inválidos.' })
  @ApiResponse({ status: 409, description: 'DNI o correo ya registrado.' })
  async crear(
    @Body() dto: CreateUsuarioDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<UsuarioResponse> {
    return this.usuariosService.crear(dto, actor, extractRequestMeta(request));
  }

  @Patch(':id')
  @RequirePermissions('usuarios.editar')
  @ApiOperation({
    summary: 'Actualizar usuario y sincronizar departamentos en transacción (desactivar revoca sesiones)',
  })
  @ApiResponse({ status: 200, description: 'Usuario actualizado correctamente.' })
  @ApiResponse({ status: 400, description: 'Datos, rol o departamentos inválidos.' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado.' })
  @ApiResponse({ status: 409, description: 'DNI o correo duplicado.' })
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUsuarioDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<UsuarioResponse> {
    return this.usuariosService.actualizar(id, dto, actor, extractRequestMeta(request));
  }

  @Delete(':id')
  @RequirePermissions('usuarios.desactivar')
  @ApiOperation({
    summary: 'Borrado lógico de usuario y revocación automática de todas sus sesiones',
  })
  @ApiResponse({ status: 200, description: 'Usuario eliminado lógicamente.' })
  @ApiResponse({ status: 400, description: 'Intento de auto-eliminación bloqueado.' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado.' })
  async eliminar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ id: string; eliminado: boolean; sesionesRevocadas: number }> {
    return this.usuariosService.eliminar(id, actor, extractRequestMeta(request));
  }

  @Post(':id/revocar-sesiones')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('usuarios.desactivar')
  @ApiOperation({
    summary: 'Revocar remotamente todas las sesiones activas de un usuario',
  })
  @ApiResponse({ status: 200, description: 'Sesiones activas revocadas.' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado.' })
  async revocarSesiones(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ usuarioId: string; sesionesRevocadas: number }> {
    return this.usuariosService.revocarSesiones(id, actor, extractRequestMeta(request));
  }
}
