import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { extractRequestMeta } from '../../common/interfaces/request-meta.interface';
import { BusquedaService } from './busqueda.service';
import { QueryBusquedaDto } from './dto/query-busqueda.dto';
import { BusquedaResponse } from './mappers/busqueda.mapper';

@ApiTags('Búsqueda Inteligente Full-Text')
@ApiBearerAuth()
@Controller('busqueda')
export class BusquedaController {
  constructor(private readonly busquedaService: BusquedaService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Búsqueda Full-Text instantánea (GIN + unaccent + pg_trgm) con resaltado <mark>, ranking, facetas y aislamiento Anti-IDOR',
  })
  @ApiResponse({
    status: 200,
    description: 'Resultados ordenados por relevancia con fragmentos resaltados y facetas.',
  })
  async buscar(
    @Query() query: QueryBusquedaDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<BusquedaResponse> {
    return this.busquedaService.buscar(query, actor, extractRequestMeta(request));
  }
}
