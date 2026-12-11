import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult, PaginatedResult } from '../../common/dto/pagination.dto';
import { AuditoriaRepository, CreateAuditoriaData } from './auditoria.repository';
import { QueryAuditoriaDto } from './dto/query-auditoria.dto';
import { AuditoriaEventoResponse, AuditoriaMapper } from './mappers/auditoria.mapper';

export type RegistrarAuditoriaInput = CreateAuditoriaData;

@Injectable()
export class AuditoriaService {
  private readonly logger = new Logger(AuditoriaService.name);

  constructor(private readonly auditoriaRepository: AuditoriaRepository) {}

  async registrar(
    input: RegistrarAuditoriaInput,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (tx) {
      await this.auditoriaRepository.create(input, tx);
      return;
    }

    try {
      await this.auditoriaRepository.create(input);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `No se pudo registrar evento de auditoría [${input.accion}/${input.entidadTipo}]: ${reason}`,
      );
    }
  }

  async listar(query: QueryAuditoriaDto): Promise<PaginatedResult<AuditoriaEventoResponse>> {
    const { items, total } = await this.auditoriaRepository.findPaginated(query);
    const mapped = items.map((evento) => AuditoriaMapper.toResponse(evento));
    return buildPaginatedResult(mapped, total, query.page, query.limit);
  }
}
