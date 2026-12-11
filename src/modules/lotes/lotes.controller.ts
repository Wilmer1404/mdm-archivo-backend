import {
  Body,
  Controller,
  Get,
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
import { CreateLoteDto, QueryLotesDto, UpdateLoteDto } from './dto/lote.dto';
import { LotesService } from './lotes.service';
import {
  LoteDetailResponse,
  LoteResponse,
  ResumenCampanaResponse,
} from './mappers/lotes.mapper';

@ApiTags('Lotes de Digitalización')
@ApiBearerAuth()
@Controller('lotes')
export class LotesController {
  constructor(private readonly lotesService: LotesService) {}

  @Get('resumen-campana')
  @RequirePermissions('lotes.ver')
  @ApiOperation({
    summary: 'Obtener avance global y desglose por año documental de la campaña de digitalización',
  })
  @ApiResponse({ status: 200, description: 'Resumen consolidado de avance de digitalización.' })
  async obtenerResumenCampana(): Promise<ResumenCampanaResponse> {
    return this.lotesService.obtenerResumenCampana();
  }

  @Get()
  @RequirePermissions('lotes.ver')
  @ApiOperation({
    summary: 'Listar lotes de digitalización paginados con filtros',
  })
  @ApiResponse({ status: 200, description: 'Listado paginado de lotes.' })
  async listar(@Query() query: QueryLotesDto): Promise<PaginatedResult<LoteResponse>> {
    return this.lotesService.listar(query);
  }

  @Get(':id')
  @RequirePermissions('lotes.ver')
  @ApiOperation({
    summary: 'Obtener detalle de un lote con su responsable, departamento y expedientes vinculados',
  })
  @ApiResponse({ status: 200, description: 'Detalle del lote.' })
  @ApiResponse({ status: 404, description: 'Lote no encontrado.' })
  async obtenerPorId(@Param('id', ParseUUIDPipe) id: string): Promise<LoteDetailResponse> {
    return this.lotesService.obtenerPorId(id);
  }

  @Post()
  @RequirePermissions('lotes.crear')
  @ApiOperation({ summary: 'Crear nuevo lote de digitalización histórica' })
  @ApiResponse({ status: 201, description: 'Lote creado correctamente.' })
  @ApiResponse({ status: 409, description: 'Código de lote duplicado.' })
  async crear(
    @Body() dto: CreateLoteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<LoteResponse> {
    return this.lotesService.crear(dto, actor, extractRequestMeta(request));
  }

  @Patch(':id')
  @RequirePermissions('lotes.editar')
  @ApiOperation({
    summary: 'Actualizar datos o transición de estado del lote (registra cerradoEn al cerrar/verificar)',
  })
  @ApiResponse({ status: 200, description: 'Lote actualizado.' })
  @ApiResponse({ status: 403, description: 'Falta permiso lotes.verificar para pasar a VERIFICADO.' })
  @ApiResponse({ status: 404, description: 'Lote no encontrado.' })
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLoteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<LoteResponse> {
    return this.lotesService.actualizar(id, dto, actor, extractRequestMeta(request));
  }
}
