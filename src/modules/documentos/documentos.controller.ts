import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { extractRequestMeta } from '../../common/interfaces/request-meta.interface';
import { DocumentosService } from './documentos.service';
import {
  QueryUrlSeguraDto,
  UpdateDocumentoDepartamentosDto,
  UploadDocumentosDto,
  UploadVersionDto,
} from './dto/documento.dto';
import {
  DocumentoResponse,
  DocumentoTextoOcrResponse,
  DocumentoVersionResponse,
  UploadDocumentosResult,
  UrlSeguraResponse,
} from './mappers/documentos.mapper';

@ApiTags('Documentos')
@ApiBearerAuth()
@Controller()
export class DocumentosController {
  constructor(private readonly documentosService: DocumentosService) {}

  @Post('expedientes/:expedienteId/documentos')
  @RequirePermissions('documentos.subir')
  @UseInterceptors(FilesInterceptor('files', 20))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: {
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description: 'Uno o más archivos (máx. 20): PDF, DOCX, XLSX, PPTX, JPG, PNG, TIFF, WEBP',
        },
        tipoDocumentoId: { type: 'integer', example: 1 },
        numeroDocumento: { type: 'string', example: 'INF-012-2026-GDU-MDM' },
        titulo: { type: 'string', example: 'Informe Técnico de Inspección' },
        fechaEmision: { type: 'string', example: '2026-03-18' },
        departamentosIds: {
          type: 'string',
          example: '[4]',
          description: 'Opcional: IDs de departamentos con acceso granular (CSV o JSON array)',
        },
      },
    },
  })
  @ApiOperation({
    summary:
      'Subir uno o varios documentos al expediente (MinIO + magic bytes + deduplicación SHA-256)',
  })
  @ApiResponse({ status: 201, description: 'Documento(s) cargado(s) correctamente.' })
  @ApiResponse({ status: 400, description: 'Magic bytes inválidos, formato o tamaño excedido.' })
  @ApiResponse({ status: 403, description: 'Sin permiso de edición sobre el expediente.' })
  @ApiResponse({ status: 409, description: 'Archivo duplicado SHA-256 en carga individual.' })
  async subirDocumentos(
    @Param('expedienteId', ParseUUIDPipe) expedienteId: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: UploadDocumentosDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<UploadDocumentosResult> {
    return this.documentosService.subirDocumentos(
      expedienteId,
      files,
      dto,
      actor,
      extractRequestMeta(request),
    );
  }

  @Get('documentos/:id')
  @RequirePermissions('documentos.ver')
  @ApiOperation({
    summary: 'Obtener metadatos detallados del documento, visibilidad granular y conteo de versiones',
  })
  @ApiResponse({ status: 200, description: 'Detalle del documento.' })
  @ApiResponse({ status: 403, description: 'Acceso restringido por departamento.' })
  @ApiResponse({ status: 404, description: 'Documento no encontrado.' })
  async obtenerPorId(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DocumentoResponse> {
    return this.documentosService.obtenerPorId(id, actor);
  }

  @Post('documentos/:id/versiones')
  @RequirePermissions('documentos.subir')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'motivoCambio'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Archivo de la nueva versión',
        },
        motivoCambio: {
          type: 'string',
          example: 'Actualización con firma digital y corrección de folios',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Subir una nueva versión inmutable del documento (incrementa versionActual)',
  })
  @ApiResponse({ status: 201, description: 'Nueva versión registrada correctamente.' })
  @ApiResponse({ status: 400, description: 'Archivo o magic bytes inválidos.' })
  @ApiResponse({ status: 409, description: 'El archivo es idéntico (SHA-256) a la versión actual.' })
  async subirNuevaVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DocumentoResponse> {
    return this.documentosService.subirNuevaVersion(
      id,
      file,
      dto,
      actor,
      extractRequestMeta(request),
    );
  }

  @Get('documentos/:id/versiones')
  @RequirePermissions('documentos.ver')
  @ApiOperation({ summary: 'Listar historial inmutable de versiones del documento (descendente)' })
  @ApiResponse({ status: 200, description: 'Historial de versiones vN..v1.' })
  async listarVersiones(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DocumentoVersionResponse[]> {
    return this.documentosService.listarVersiones(id, actor);
  }

  @Get('documentos/:id/texto-ocr')
  @RequirePermissions('documentos.ver')
  @ApiOperation({
    summary: 'Obtener el texto extraído por Tika/Tesseract OCR y estado de indexación del documento',
  })
  @ApiResponse({ status: 200, description: 'Contenido textual extraído y metadatos OCR.' })
  @ApiResponse({ status: 403, description: 'Acceso restringido por departamento.' })
  @ApiResponse({ status: 404, description: 'Documento no encontrado.' })
  async obtenerTextoOcr(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DocumentoTextoOcrResponse> {
    return this.documentosService.obtenerTextoOcr(id, actor);
  }

  @Get('documentos/:id/url-segura')
  @RequirePermissions('documentos.ver')
  @ApiOperation({
    summary: 'Generar URL prefirmada temporal en MinIO para previsualizar o descargar (auditada)',
  })
  @ApiResponse({ status: 200, description: 'URL prefirmada generada correctamente.' })
  @ApiResponse({ status: 403, description: 'Sin acceso departamental o permiso de descarga.' })
  @ApiResponse({ status: 404, description: 'Documento o versión solicitada no encontrada.' })
  async generarUrlSegura(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryUrlSeguraDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<UrlSeguraResponse> {
    return this.documentosService.generarUrlSegura(id, query, actor, extractRequestMeta(request));
  }

  @Put('documentos/:id/departamentos')
  @RequirePermissions('documentos.editar')
  @ApiOperation({
    summary:
      'Configurar visibilidad granular del documento por departamento (array vacío hereda del expediente)',
  })
  @ApiResponse({ status: 200, description: 'Política de acceso granular actualizada.' })
  async actualizarAccesoDepartamentos(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentoDepartamentosDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DocumentoResponse> {
    return this.documentosService.actualizarAccesoDepartamentos(
      id,
      dto,
      actor,
      extractRequestMeta(request),
    );
  }

  @Delete('documentos/:id')
  @RequirePermissions('documentos.eliminar')
  @ApiOperation({
    summary: 'Borrado lógico del documento (conserva el binario en MinIO por integridad auditable)',
  })
  @ApiResponse({ status: 200, description: 'Documento eliminado lógicamente.' })
  async eliminar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ id: string; eliminado: boolean }> {
    return this.documentosService.eliminar(id, actor, extractRequestMeta(request));
  }
}
