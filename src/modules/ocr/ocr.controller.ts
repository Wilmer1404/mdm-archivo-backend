import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { QueryColaOcrDto } from './dto/query-cola-ocr.dto';
import { ColaOcrItemResponse, OcrResumenResponse } from './mappers/ocr.mapper';
import { OcrService } from './ocr.service';

@ApiTags('Monitor OCR y Cola de Indexación')
@ApiBearerAuth()
@Controller('ocr')
export class OcrController {
  constructor(private readonly ocrService: OcrService) {}

  @Get('resumen')
  @ApiOperation({
    summary:
      'Obtener estado de salud de Redis/Tika, métricas en vivo de BullMQ y conteo de indexación OCR',
  })
  @ApiResponse({ status: 200, description: 'Resumen operativo del motor OCR.' })
  @ApiResponse({ status: 403, description: 'Requiere permiso auditoria.ver u ocr.reprocesar.' })
  async obtenerResumen(@CurrentUser() actor: AuthenticatedUser): Promise<OcrResumenResponse> {
    return this.ocrService.obtenerResumen(actor);
  }

  @Get('cola')
  @ApiOperation({
    summary: 'Listar trabajos de la cola de indexación OCR paginados con filtros',
  })
  @ApiResponse({ status: 200, description: 'Listado paginado de trabajos de indexación.' })
  @ApiResponse({ status: 403, description: 'Requiere permiso auditoria.ver u ocr.reprocesar.' })
  async listarCola(
    @Query() query: QueryColaOcrDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedResult<ColaOcrItemResponse>> {
    return this.ocrService.listarCola(query, actor);
  }

  @Post('reprocesar/:documentoId')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions('ocr.reprocesar')
  @ApiOperation({
    summary: 'Reencolar manualmente un documento específico para extracción Tika/Tesseract OCR',
  })
  @ApiResponse({ status: 202, description: 'Documento reencolado para procesamiento OCR.' })
  @ApiResponse({ status: 404, description: 'Documento activo no encontrado.' })
  async reprocesarDocumento(
    @Param('documentoId', ParseUUIDPipe) documentoId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ documentoId: string; colaId: string; jobIdBullmq: string; estado: string }> {
    return this.ocrService.reprocesarDocumento(documentoId, actor, extractRequestMeta(request));
  }

  @Post('reprocesar-fallidos')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions('ocr.reprocesar')
  @ApiOperation({
    summary: 'Reencolar en lote todos los documentos activos con estadoIndexacion = ERROR',
  })
  @ApiResponse({ status: 202, description: 'Documentos fallidos reencolados.' })
  async reprocesarFallidos(
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ totalReencolados: number; documentoIds: string[] }> {
    return this.ocrService.reprocesarFallidos(actor, extractRequestMeta(request));
  }
}
