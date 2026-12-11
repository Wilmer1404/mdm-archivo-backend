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
import { DerivacionesService } from './derivaciones.service';
import {
  DerivarExpedienteDto,
  QueryDerivacionesDto,
  RechazarDerivacionDto,
} from './dto/derivacion.dto';
import { DerivacionResponse } from './mappers/derivaciones.mapper';

@ApiTags('Derivaciones')
@ApiBearerAuth()
@Controller()
export class DerivacionesController {
  constructor(private readonly derivacionesService: DerivacionesService) {}

  @Post('expedientes/:id/derivar')
  @RequirePermissions('derivaciones.enviar')
  @ApiOperation({
    summary:
      'Derivar expediente entre áreas otorgando visibilidad inmediata al departamento destino',
  })
  @ApiResponse({ status: 201, description: 'Derivación registrada correctamente.' })
  @ApiResponse({ status: 400, description: 'Origen y destino iguales o áreas inválidas.' })
  @ApiResponse({ status: 403, description: 'Sin acceso al expediente o departamento origen.' })
  async derivar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DerivarExpedienteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DerivacionResponse> {
    return this.derivacionesService.derivar(id, dto, actor, extractRequestMeta(request));
  }

  @Get('derivaciones')
  @RequirePermissions('derivaciones.ver')
  @ApiOperation({
    summary: 'Listar derivaciones paginadas por bandeja (recibidos, enviados, todos)',
  })
  @ApiResponse({ status: 200, description: 'Bandeja paginada de derivaciones.' })
  async listar(
    @Query() query: QueryDerivacionesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedResult<DerivacionResponse>> {
    return this.derivacionesService.listar(query, actor);
  }

  @Get('expedientes/:id/derivaciones')
  @RequirePermissions('derivaciones.ver')
  @ApiOperation({ summary: 'Obtener historial cronológico de derivaciones de un expediente' })
  @ApiResponse({ status: 200, description: 'Historial de derivaciones del expediente.' })
  @ApiResponse({ status: 403, description: 'Sin acceso departamental al expediente.' })
  async listarPorExpediente(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DerivacionResponse[]> {
    return this.derivacionesService.listarPorExpediente(id, actor);
  }

  @Patch('derivaciones/:id/recibir')
  @RequirePermissions('derivaciones.recibir')
  @ApiOperation({ summary: 'Recepcionar una derivación en estado ENVIADO' })
  @ApiResponse({ status: 200, description: 'Derivación marcada como RECIBIDO.' })
  @ApiResponse({ status: 400, description: 'La derivación no está en estado ENVIADO.' })
  @ApiResponse({ status: 403, description: 'El usuario no pertenece al departamento destino.' })
  async recibir(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DerivacionResponse> {
    return this.derivacionesService.recibir(id, actor, extractRequestMeta(request));
  }

  @Patch('derivaciones/:id/rechazar')
  @RequirePermissions('derivaciones.recibir')
  @ApiOperation({ summary: 'Rechazar una derivación en estado ENVIADO indicando motivo' })
  @ApiResponse({ status: 200, description: 'Derivación marcada como RECHAZADO.' })
  @ApiResponse({ status: 400, description: 'Observación ausente o estado inválido.' })
  @ApiResponse({ status: 403, description: 'El usuario no pertenece al departamento destino.' })
  async rechazar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RechazarDerivacionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<DerivacionResponse> {
    return this.derivacionesService.rechazar(id, dto, actor, extractRequestMeta(request));
  }
}
