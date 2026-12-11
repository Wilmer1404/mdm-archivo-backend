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
import { CatalogosService } from './catalogos.service';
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
  EtiquetaResponse,
  TipoDocumentoResponse,
} from './mappers/catalogos.mapper';

@ApiTags('Catálogos — Administrados')
@ApiBearerAuth()
@Controller('administrados')
export class AdministradosController {
  constructor(private readonly catalogosService: CatalogosService) {}

  @Get()
  @RequirePermissions('expedientes.ver')
  @ApiOperation({ summary: 'Listar administrados paginados con filtros de búsqueda y tipo' })
  @ApiResponse({ status: 200, description: 'Listado paginado de administrados.' })
  async listar(
    @Query() query: QueryAdministradosDto,
  ): Promise<PaginatedResult<AdministradoResponse>> {
    return this.catalogosService.listarAdministrados(query);
  }

  @Get(':id')
  @RequirePermissions('expedientes.ver')
  @ApiOperation({ summary: 'Obtener detalle de un administrado por UUID' })
  @ApiResponse({ status: 200, description: 'Detalle del administrado.' })
  @ApiResponse({ status: 404, description: 'Administrado no encontrado.' })
  async obtenerPorId(@Param('id', ParseUUIDPipe) id: string): Promise<AdministradoResponse> {
    return this.catalogosService.obtenerAdministradoPorId(id);
  }

  @Post()
  @RequirePermissions('expedientes.crear')
  @ApiOperation({ summary: 'Registrar un nuevo administrado (persona natural, jurídica o entidad)' })
  @ApiResponse({ status: 201, description: 'Administrado creado correctamente.' })
  @ApiResponse({ status: 409, description: 'Documento de identidad duplicado.' })
  async crear(
    @Body() dto: CreateAdministradoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<AdministradoResponse> {
    return this.catalogosService.crearAdministrado(dto, actor, extractRequestMeta(request));
  }

  @Patch(':id')
  @RequirePermissions('expedientes.editar')
  @ApiOperation({ summary: 'Actualizar datos de un administrado' })
  @ApiResponse({ status: 200, description: 'Administrado actualizado.' })
  @ApiResponse({ status: 404, description: 'Administrado no encontrado.' })
  @ApiResponse({ status: 409, description: 'Documento duplicado en otro administrado.' })
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdministradoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<AdministradoResponse> {
    return this.catalogosService.actualizarAdministrado(id, dto, actor, extractRequestMeta(request));
  }
}

@ApiTags('Catálogos — Tipos de Documento')
@ApiBearerAuth()
@Controller('tipos-documento')
export class TiposDocumentoController {
  constructor(private readonly catalogosService: CatalogosService) {}

  @Get()
  @RequirePermissions('documentos.ver')
  @ApiOperation({ summary: 'Listar catálogo de tipos de documento municipal' })
  @ApiResponse({ status: 200, description: 'Lista de tipos de documento.' })
  async listar(@Query() query: QueryTiposDocumentoDto): Promise<TipoDocumentoResponse[]> {
    return this.catalogosService.listarTiposDocumento(query);
  }

  @Post()
  @RequirePermissions('departamentos.crear')
  @ApiOperation({ summary: 'Crear nuevo tipo de documento (uso administrativo)' })
  @ApiResponse({ status: 201, description: 'Tipo de documento creado.' })
  @ApiResponse({ status: 409, description: 'Código duplicado.' })
  async crear(
    @Body() dto: CreateTipoDocumentoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<TipoDocumentoResponse> {
    return this.catalogosService.crearTipoDocumento(dto, actor, extractRequestMeta(request));
  }

  @Patch(':id')
  @RequirePermissions('departamentos.editar')
  @ApiOperation({ summary: 'Actualizar tipo de documento (uso administrativo)' })
  @ApiResponse({ status: 200, description: 'Tipo de documento actualizado.' })
  @ApiResponse({ status: 404, description: 'Tipo de documento no encontrado.' })
  async actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTipoDocumentoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<TipoDocumentoResponse> {
    return this.catalogosService.actualizarTipoDocumento(id, dto, actor, extractRequestMeta(request));
  }
}

@ApiTags('Catálogos — Etiquetas')
@ApiBearerAuth()
@Controller('etiquetas')
export class EtiquetasController {
  constructor(private readonly catalogosService: CatalogosService) {}

  @Get()
  @RequirePermissions('expedientes.ver')
  @ApiOperation({ summary: 'Listar todas las etiquetas disponibles' })
  @ApiResponse({ status: 200, description: 'Listado de etiquetas.' })
  async listar(): Promise<EtiquetaResponse[]> {
    return this.catalogosService.listarEtiquetas();
  }

  @Post()
  @RequirePermissions('expedientes.crear')
  @ApiOperation({ summary: 'Crear una nueva etiqueta clasificadora' })
  @ApiResponse({ status: 201, description: 'Etiqueta creada.' })
  @ApiResponse({ status: 409, description: 'Nombre de etiqueta duplicado.' })
  async crear(
    @Body() dto: CreateEtiquetaDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<EtiquetaResponse> {
    return this.catalogosService.crearEtiqueta(dto, actor, extractRequestMeta(request));
  }

  @Delete(':id')
  @RequirePermissions('expedientes.editar')
  @ApiOperation({ summary: 'Eliminar una etiqueta del catálogo' })
  @ApiResponse({ status: 200, description: 'Etiqueta eliminada.' })
  @ApiResponse({ status: 404, description: 'Etiqueta no encontrada.' })
  async eliminar(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ id: number; eliminada: boolean }> {
    return this.catalogosService.eliminarEtiqueta(id, actor, extractRequestMeta(request));
  }
}
