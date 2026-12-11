import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { extractRequestMeta } from '../../common/interfaces/request-meta.interface';
import { DepartamentosService } from './departamentos.service';
import { CreateDepartamentoDto } from './dto/create-departamento.dto';
import { QueryDepartamentosDto } from './dto/query-departamentos.dto';
import { UpdateDepartamentoDto } from './dto/update-departamento.dto';
import {
  DepartamentoDetailResponse,
  DepartamentoNodo,
  DepartamentoResponse,
} from './mappers/departamentos.mapper';

@ApiTags('Departamentos')
@ApiBearerAuth()
@Controller('departamentos')
export class DepartamentosController {
  constructor(private readonly departamentosService: DepartamentosService) {}

  @Get()
  @RequirePermissions('departamentos.ver')
  @ApiOperation({
    summary: 'Listar departamentos municipales filtrables por estado y búsqueda',
  })
  @ApiResponse({ status: 200, description: 'Listado de departamentos.' })
  async listar(@Query() query: QueryDepartamentosDto): Promise<DepartamentoResponse[]> {
    return this.departamentosService.listar(query);
  }

  @Get('arbol')
  @RequirePermissions('departamentos.ver')
  @ApiOperation({
    summary: 'Obtener el organigrama jerárquico anidado con conteo de usuarios y expedientes',
  })
  @ApiQuery({
    name: 'incluirInactivos',
    required: false,
    type: Boolean,
    description: 'Incluir departamentos inactivos en el árbol (por defecto false)',
  })
  @ApiResponse({ status: 200, description: 'Árbol jerárquico de departamentos.' })
  async obtenerArbol(
    @Query('incluirInactivos') incluirInactivos?: string,
  ): Promise<DepartamentoNodo[]> {
    const soloActivos = incluirInactivos !== 'true';
    return this.departamentosService.obtenerArbol(soloActivos);
  }

  @Get(':id')
  @RequirePermissions('departamentos.ver')
  @ApiOperation({
    summary: 'Obtener detalle de un departamento con padre, hijos directos y usuarios asignados',
  })
  @ApiResponse({ status: 200, description: 'Detalle del departamento.' })
  @ApiResponse({ status: 404, description: 'Departamento no encontrado.' })
  async obtenerPorId(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<DepartamentoDetailResponse> {
    return this.departamentosService.obtenerPorId(id);
  }

  @Post()
  @RequirePermissions('departamentos.crear')
  @ApiOperation({
    summary: 'Crear un nuevo departamento o unidad orgánica municipal',
  })
  @ApiResponse({ status: 201, description: 'Departamento creado correctamente.' })
  @ApiResponse({ status: 400, description: 'Padre inexistente o inactivo.' })
  @ApiResponse({ status: 409, description: 'Sigla duplicada.' })
  async crear(
    @Body() dto: CreateDepartamentoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DepartamentoResponse> {
    return this.departamentosService.crear(dto, actor, extractRequestMeta(request));
  }

  @Patch(':id')
  @RequirePermissions('departamentos.editar')
  @ApiOperation({
    summary: 'Actualizar departamento (valida prevención de ciclos jerárquicos)',
  })
  @ApiResponse({ status: 200, description: 'Departamento actualizado correctamente.' })
  @ApiResponse({ status: 400, description: 'Ciclo jerárquico detectado o datos inválidos.' })
  @ApiResponse({ status: 404, description: 'Departamento no encontrado.' })
  @ApiResponse({ status: 409, description: 'Sigla duplicada o tiene subdepartamentos activos.' })
  async actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDepartamentoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DepartamentoResponse> {
    return this.departamentosService.actualizar(id, dto, actor, extractRequestMeta(request));
  }

  @Delete(':id')
  @RequirePermissions('departamentos.editar')
  @ApiOperation({
    summary: 'Desactivar lógicamente un departamento (impide si posee subdepartamentos activos)',
  })
  @ApiResponse({ status: 200, description: 'Departamento desactivado.' })
  @ApiResponse({ status: 404, description: 'Departamento no encontrado.' })
  @ApiResponse({ status: 409, description: 'El departamento posee subdepartamentos activos.' })
  async desactivar(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DepartamentoResponse> {
    return this.departamentosService.desactivar(id, actor, extractRequestMeta(request));
  }
}
