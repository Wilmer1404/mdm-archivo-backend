import { Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AccessControlService } from '../../common/security/access-control.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { BusquedaRepository } from './busqueda.repository';
import { QueryBusquedaDto } from './dto/query-busqueda.dto';
import { BusquedaItemResponse, BusquedaResponse } from './mappers/busqueda.mapper';

function normalizeRelevancePercentage(relevancia: number, maxRelevancia: number): number {
  if (relevancia <= 0) {
    return 1;
  }
  const reference = Math.max(maxRelevancia, 0.5);
  const ratio = Math.min(1, relevancia / reference);
  return Math.max(1, Math.min(100, Math.round(ratio * 100)));
}

@Injectable()
export class BusquedaService {
  constructor(
    private readonly busquedaRepository: BusquedaRepository,
    private readonly accessControlService: AccessControlService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async buscar(
    query: QueryBusquedaDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<BusquedaResponse> {
    const start = Date.now();

    const hasGlobalVisibility = this.accessControlService.hasGlobalVisibility(actor);
    const userDepartamentoIds = this.accessControlService.getUserDepartamentoIds(actor);

    const { rows, total, porAnio, porExtension, porDepartamento } =
      await this.busquedaRepository.executeSearch(query, {
        hasGlobalVisibility,
        userDepartamentoIds,
      });

    const uniqueExpedienteIds = Array.from(new Set(rows.map((r) => r.expediente_id)));
    const deptosMap =
      await this.busquedaRepository.findDepartamentosByExpedienteIds(uniqueExpedienteIds);

    const maxRelevancia = rows.reduce((max, row) => Math.max(max, Number(row.relevancia)), 0);

    const items: BusquedaItemResponse[] = rows.map((row) => {
      const relevancia = Math.round(Number(row.relevancia) * 10000) / 10000;
      return {
        documentoId: row.documento_id,
        expedienteId: row.expediente_id,
        codigoExpediente: row.codigo_expediente,
        anio: Number(row.anio),
        asunto: row.asunto,
        estadoExpediente: row.estado_expediente,
        titulo: row.titulo,
        numeroDocumento: row.numero_documento,
        nombreOriginal: row.nombre_original,
        extension: row.extension,
        mimeType: row.mime_type,
        tamanoBytes: Number(row.tamano_bytes),
        estadoIndexacion: row.estado_indexacion,
        metodoExtraccion: row.metodo_extraccion,
        relevancia,
        porcentajeCoincidencia: normalizeRelevancePercentage(relevancia, maxRelevancia),
        fragmento: row.fragmento,
        departamentos: deptosMap.get(row.expediente_id) ?? [],
        creadoEn:
          row.creado_en instanceof Date
            ? row.creado_en.toISOString()
            : new Date(row.creado_en).toISOString(),
      };
    });

    const elapsedMs = Date.now() - start;

    // Registrar auditoría sin bloquear la respuesta de búsqueda
    void this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'BUSQUEDA',
      entidadTipo: 'Busqueda',
      entidadId: null,
      detalleJson: {
        q: query.q,
        filtros: {
          anioDesde: query.anioDesde ?? null,
          anioHasta: query.anioHasta ?? null,
          departamentoIds: query.departamentoIds ?? null,
          extensiones: query.extensiones ?? null,
          estadoExpediente: query.estadoExpediente ?? null,
          soloOcr: query.soloOcr ?? false,
        },
        totalResultados: total,
        elapsedMs,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
      elapsedMs,
      facets: {
        porAnio,
        porExtension,
        porDepartamento,
      },
    };
  }
}
