import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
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
import {
  AsignarDepartamentoExpedienteDto,
  CreateExpedienteDto,
  QueryExpedientesDto,
  UpdateExpedienteDto,
} from './dto/expediente.dto';
import { ExpedientesService } from './expedientes.service';
import {
  ExpedienteDetailResponse,
  ExpedienteListItemResponse,
  ExpedientesResumenKpiResponse,
} from './mappers/expedientes.mapper';

@ApiTags('Expedientes')
@ApiBearerAuth()
@Controller('expedientes')
export class ExpedientesController {
  constructor(private readonly expedientesService: ExpedientesService) {}

  @Get('resumen-kpi')
  @RequirePermissions('expedientes.ver')
  @ApiOperation({
    summary: 'Obtener métricas KPI de expedientes, documentos OCR y avance de lotes según alcance del usuario',
  })
  @ApiResponse({ status: 200, description: 'Resumen KPI para tarjetas del Dashboard.' })
  async obtenerResumenKpi(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ExpedientesResumenKpiResponse> {
    return this.expedientesService.obtenerResumenKpi(actor);
  }

  @Get()
  @RequirePermissions('expedientes.ver')
  @ApiOperation({
    summary: 'Listar expedientes paginados con filtros y aislamiento departamental Anti-IDOR',
  })
  @ApiResponse({ status: 200, description: 'Listado paginado de expedientes.' })
  async listar(
    @Query() query: QueryExpedientesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedResult<ExpedienteListItemResponse>> {
    return this.expedientesService.listar(query, actor);
  }

  @Get(':id')
  @RequirePermissions('expedientes.ver')
  @ApiOperation({
    summary: 'Obtener detalle completo del expediente, documentos visibles y conteo de derivaciones',
  })
  @ApiResponse({ status: 200, description: 'Detalle del expediente.' })
  @ApiResponse({ status: 403, description: 'Sin acceso departamental al expediente (Anti-IDOR).' })
  @ApiResponse({ status: 404, description: 'Expediente no encontrado.' })
  async obtenerPorId(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ExpedienteDetailResponse> {
    return this.expedientesService.obtenerPorId(id, actor);
  }

  @Post()
  @RequirePermissions('expedientes.crear')
  @ApiOperation({
    summary: 'Registrar expediente en transacción (autogenera código EXP-ANIO-CORRELATIVO-MDM si se omite)',
  })
  @ApiResponse({ status: 201, description: 'Expediente registrado correctamente.' })
  @ApiResponse({ status: 409, description: 'Código de expediente duplicado.' })
  async crear(
    @Body() dto: CreateExpedienteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<ExpedienteListItemResponse> {
    return this.expedientesService.crear(dto, actor, extractRequestMeta(request));
  }

  @Patch(':id')
  @RequirePermissions('expedientes.editar')
  @ApiOperation({ summary: 'Actualizar metadatos y etiquetas del expediente' })
  @ApiResponse({ status: 200, description: 'Expediente actualizado.' })
  @ApiResponse({ status: 403, description: 'Sin permiso de edición departamental.' })
  @ApiResponse({ status: 404, description: 'Expediente no encontrado.' })
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpedienteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<ExpedienteListItemResponse> {
    return this.expedientesService.actualizar(id, dto, actor, extractRequestMeta(request));
  }

  @Delete(':id')
  @RequirePermissions('expedientes.eliminar')
  @ApiOperation({ summary: 'Borrado lógico del expediente (estado ANULADO + deletedAt)' })
  @ApiResponse({ status: 200, description: 'Expediente anulado lógicamente.' })
  @ApiResponse({ status: 403, description: 'Sin permiso de edición departamental.' })
  @ApiResponse({ status: 404, description: 'Expediente no encontrado.' })
  async eliminar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ id: string; eliminado: boolean }> {
    return this.expedientesService.eliminar(id, actor, extractRequestMeta(request));
  }

  @Post(':id/departamentos')
  @RequirePermissions('expedientes.editar')
  @ApiOperation({ summary: 'Asignar o actualizar el vínculo de un departamento con el expediente' })
  @ApiResponse({ status: 201, description: 'Departamento asignado/actualizado en el expediente.' })
  async asignarDepartamento(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AsignarDepartamentoExpedienteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<ExpedienteListItemResponse> {
    return this.expedientesService.asignarDepartamento(id, dto, actor, extractRequestMeta(request));
  }

  @Delete(':id/departamentos/:departamentoId')
  @RequirePermissions('expedientes.editar')
  @ApiOperation({
    summary: 'Retirar un departamento vinculado (impide dejar el expediente sin propietario)',
  })
  @ApiResponse({ status: 200, description: 'Departamento retirado del expediente.' })
  @ApiResponse({ status: 400, description: 'No se puede dejar el expediente sin propietario.' })
  async removerDepartamento(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('departamentoId', ParseIntPipe) departamentoId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ expedienteId: string; departamentoId: number; removido: boolean }> {
    return this.expedientesService.removerDepartamento(
      id,
      departamentoId,
      actor,
      extractRequestMeta(request),
    );
  }
}
