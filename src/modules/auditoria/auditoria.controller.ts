import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { PaginatedResult } from '../../common/dto/pagination.dto';
import { AuditoriaService } from './auditoria.service';
import { QueryAuditoriaDto } from './dto/query-auditoria.dto';
import { AuditoriaEventoResponse } from './mappers/auditoria.mapper';

@ApiTags('Auditoría')
@ApiBearerAuth()
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly auditoriaService: AuditoriaService) {}

  @Get()
  @RequirePermissions('auditoria.ver')
  @ApiOperation({
    summary: 'Listar eventos de auditoría paginados con filtros',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado paginado de eventos de auditoría ordenados por fecha descendente.',
  })
  async listar(
    @Query() query: QueryAuditoriaDto,
  ): Promise<PaginatedResult<AuditoriaEventoResponse>> {
    return this.auditoriaService.listar(query);
  }
}
