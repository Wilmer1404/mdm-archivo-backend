import { Injectable } from '@nestjs/common';
import {
  EstadoExpediente,
  EstadoIndexacion,
  MetodoExtraccion,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryBusquedaDto } from './dto/query-busqueda.dto';
import {
  BusquedaDepartamentoChip,
  FacetAnioItem,
  FacetDepartamentoItem,
  FacetExtensionItem,
} from './mappers/busqueda.mapper';

export interface BusquedaRawRow {
  documento_id: string;
  expediente_id: string;
  codigo_expediente: string;
  anio: number;
  asunto: string;
  estado_expediente: EstadoExpediente;
  titulo: string;
  numero_documento: string | null;
  nombre_original: string;
  extension: string;
  mime_type: string;
  tamano_bytes: bigint;
  estado_indexacion: EstadoIndexacion;
  metodo_extraccion: MetodoExtraccion | null;
  relevancia: number;
  fragmento: string;
  creado_en: Date;
}

interface CountRawRow {
  total: bigint;
}

interface FacetAnioRawRow {
  anio: number;
  total: bigint;
}

interface FacetExtensionRawRow {
  extension: string;
  total: bigint;
}

interface FacetDepartamentoRawRow {
  id: number;
  sigla: string;
  nombre: string;
  total: bigint;
}

export interface BusquedaExecutionScope {
  hasGlobalVisibility: boolean;
  userDepartamentoIds: number[];
}

@Injectable()
export class BusquedaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async executeSearch(
    query: QueryBusquedaDto,
    scope: BusquedaExecutionScope,
  ): Promise<{
    rows: BusquedaRawRow[];
    total: number;
    porAnio: FacetAnioItem[];
    porExtension: FacetExtensionItem[];
    porDepartamento: FacetDepartamentoItem[];
  }> {
    const q = query.q.trim();
    const conditions: Prisma.Sql[] = [
      Prisma.sql`d.deleted_at IS NULL`,
      Prisma.sql`e.deleted_at IS NULL`,
    ];

    // 1. Aislamiento estricto Anti-IDOR dentro del SQL
    if (!scope.hasGlobalVisibility) {
      const userDeptIds = scope.userDepartamentoIds;
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1
          FROM expediente_departamento ed_sec
          WHERE ed_sec.expediente_id = e.id
            AND ed_sec.departamento_id = ANY(${userDeptIds}::int[])
        )`,
      );
      conditions.push(
        Prisma.sql`(
          NOT EXISTS (
            SELECT 1
            FROM documento_departamento dd_sec
            WHERE dd_sec.documento_id = d.id
          )
          OR EXISTS (
            SELECT 1
            FROM documento_departamento dd_sec
            WHERE dd_sec.documento_id = d.id
              AND dd_sec.departamento_id = ANY(${userDeptIds}::int[])
          )
        )`,
      );
    }

    // 2. Filtros combinados
    if (query.anioDesde !== undefined) {
      conditions.push(Prisma.sql`e.anio >= ${query.anioDesde}`);
    }

    if (query.anioHasta !== undefined) {
      conditions.push(Prisma.sql`e.anio <= ${query.anioHasta}`);
    }

    if (query.departamentoIds && query.departamentoIds.length > 0) {
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1
          FROM expediente_departamento ed_flt
          WHERE ed_flt.expediente_id = e.id
            AND ed_flt.departamento_id = ANY(${query.departamentoIds}::int[])
        )`,
      );
    }

    if (query.extensiones && query.extensiones.length > 0) {
      conditions.push(Prisma.sql`LOWER(d.extension) = ANY(${query.extensiones}::text[])`);
    }

    if (query.estadoExpediente !== undefined) {
      conditions.push(Prisma.sql`e.estado::text = ${query.estadoExpediente}`);
    }

    // 3. Condición de coincidencia FTS + trigramas/unaccent
    if (query.soloOcr) {
      conditions.push(Prisma.sql`d.estado_indexacion::text = 'INDEXADO'`);
      conditions.push(Prisma.sql`f.search_vector IS NOT NULL`);
      conditions.push(
        Prisma.sql`(
          (query_ctx.tsq <> ''::tsquery AND f.search_vector @@ query_ctx.tsq)
          OR unaccent(lower(f.texto_extraido)) LIKE '%' || query_ctx.q_norm || '%'
        )`,
      );
    } else {
      conditions.push(
        Prisma.sql`(
          (query_ctx.tsq <> ''::tsquery AND f.search_vector IS NOT NULL AND f.search_vector @@ query_ctx.tsq)
          OR unaccent(lower(e.codigo_expediente)) LIKE '%' || query_ctx.q_norm || '%'
          OR unaccent(lower(COALESCE(d.numero_documento, ''))) LIKE '%' || query_ctx.q_norm || '%'
          OR unaccent(lower(e.asunto)) LIKE '%' || query_ctx.q_norm || '%'
          OR unaccent(lower(d.titulo)) LIKE '%' || query_ctx.q_norm || '%'
          OR unaccent(lower(COALESCE(a.numero_documento, ''))) LIKE '%' || query_ctx.q_norm || '%'
          OR unaccent(lower(COALESCE(a.nombre_razon_social, ''))) LIKE '%' || query_ctx.q_norm || '%'
          OR similarity(unaccent(lower(e.asunto)), query_ctx.q_norm) > 0.25
          OR similarity(unaccent(lower(d.titulo)), query_ctx.q_norm) > 0.25
        )`,
      );
    }

    const whereClause = Prisma.join(conditions, ' AND ');
    const offset = (query.page - 1) * query.limit;

    const queryCtxCte = Prisma.sql`
      WITH query_ctx AS (
        SELECT
          websearch_to_tsquery('spanish', unaccent(${q})) AS tsq,
          unaccent(lower(${q})) AS q_norm
      )
    `;

    const fromJoinSql = Prisma.sql`
      FROM documentos d
      INNER JOIN expedientes e ON e.id = d.expediente_id
      LEFT JOIN documento_contenido_fts f ON f.documento_id = d.id
      LEFT JOIN administrados a ON a.id = e.administrado_id
      CROSS JOIN query_ctx
      WHERE ${whereClause}
    `;

    const departamentoFacetFilter = !scope.hasGlobalVisibility
      ? Prisma.sql`AND dep.id = ANY(${scope.userDepartamentoIds}::int[])`
      : Prisma.empty;

    const [rows, countRows, anioRows, extRows, deptoRows] = await Promise.all([
      this.prisma.$queryRaw<BusquedaRawRow[]>`
        ${queryCtxCte}
        SELECT
          d.id AS documento_id,
          e.id AS expediente_id,
          e.codigo_expediente,
          e.anio,
          e.asunto,
          e.estado AS estado_expediente,
          d.titulo,
          d.numero_documento,
          d.nombre_original,
          d.extension,
          d.mime_type,
          d.tamano_bytes,
          d.estado_indexacion,
          f.metodo_extraccion,
          (
            COALESCE(
              CASE
                WHEN query_ctx.tsq <> ''::tsquery AND f.search_vector IS NOT NULL
                  THEN ts_rank_cd(f.search_vector, query_ctx.tsq)
                ELSE 0
              END,
              0
            )
            + CASE
                WHEN unaccent(lower(e.codigo_expediente)) = query_ctx.q_norm THEN 2.0
                WHEN unaccent(lower(e.codigo_expediente)) LIKE '%' || query_ctx.q_norm || '%' THEN 0.8
                ELSE 0
              END
            + GREATEST(
                similarity(unaccent(lower(e.asunto)), query_ctx.q_norm),
                similarity(unaccent(lower(d.titulo)), query_ctx.q_norm)
              ) * 0.5
          )::float8 AS relevancia,
          ts_headline(
            'spanish',
            COALESCE(NULLIF(f.texto_extraido, ''), e.asunto),
            query_ctx.tsq,
            'StartSel=<mark>, StopSel=</mark>, MaxWords=32, MinWords=12, ShortWord=3'
          ) AS fragmento,
          d.creado_en
        ${fromJoinSql}
        ORDER BY relevancia DESC, d.creado_en DESC
        LIMIT ${query.limit}
        OFFSET ${offset}
      `,
      this.prisma.$queryRaw<CountRawRow[]>`
        ${queryCtxCte}
        SELECT COUNT(*)::bigint AS total
        ${fromJoinSql}
      `,
      this.prisma.$queryRaw<FacetAnioRawRow[]>`
        ${queryCtxCte}
        SELECT e.anio, COUNT(*)::bigint AS total
        ${fromJoinSql}
        GROUP BY e.anio
        ORDER BY e.anio DESC
      `,
      this.prisma.$queryRaw<FacetExtensionRawRow[]>`
        ${queryCtxCte}
        SELECT LOWER(d.extension) AS extension, COUNT(*)::bigint AS total
        ${fromJoinSql}
        GROUP BY LOWER(d.extension)
        ORDER BY total DESC, extension ASC
      `,
      this.prisma.$queryRaw<FacetDepartamentoRawRow[]>`
        ${queryCtxCte},
        matched_docs AS (
          SELECT d.id AS documento_id, e.id AS expediente_id
          ${fromJoinSql}
        )
        SELECT dep.id, dep.sigla, dep.nombre, COUNT(DISTINCT md.documento_id)::bigint AS total
        FROM matched_docs md
        INNER JOIN expediente_departamento ed ON ed.expediente_id = md.expediente_id
        INNER JOIN departamentos dep ON dep.id = ed.departamento_id
        WHERE dep.activo = true
        ${departamentoFacetFilter}
        GROUP BY dep.id, dep.sigla, dep.nombre
        ORDER BY total DESC, dep.sigla ASC
      `,
    ]);

    return {
      rows,
      total: Number(countRows[0]?.total ?? 0n),
      porAnio: anioRows.map((r) => ({ anio: Number(r.anio), total: Number(r.total) })),
      porExtension: extRows.map((r) => ({ extension: r.extension, total: Number(r.total) })),
      porDepartamento: deptoRows.map((r) => ({
        id: Number(r.id),
        sigla: r.sigla,
        nombre: r.nombre,
        total: Number(r.total),
      })),
    };
  }

  async findDepartamentosByExpedienteIds(
    expedienteIds: string[],
  ): Promise<Map<string, BusquedaDepartamentoChip[]>> {
    const result = new Map<string, BusquedaDepartamentoChip[]>();
    if (expedienteIds.length === 0) {
      return result;
    }

    const links = await this.prisma.expedienteDepartamento.findMany({
      where: {
        expedienteId: { in: expedienteIds },
      },
      include: {
        departamento: {
          select: {
            id: true,
            sigla: true,
            nombre: true,
          },
        },
      },
      orderBy: {
        departamento: {
          sigla: 'asc',
        },
      },
    });

    for (const link of links) {
      const list = result.get(link.expedienteId) ?? [];
      list.push({
        id: link.departamento.id,
        sigla: link.departamento.sigla,
        nombre: link.departamento.nombre,
      });
      result.set(link.expedienteId, list);
    }

    return result;
  }
}
