-- =============================================================================
-- Migración Complementaria: Extensiones FTS, Trigger de Search Vector e Índices
-- =============================================================================

-- 1. Extensiones PostgreSQL para búsqueda sin tildes y similitud trigram
CREATE EXTENSION IF NOT EXISTS "unaccent";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 2. Función y Trigger para actualización automática de search_vector
CREATE OR REPLACE FUNCTION fn_actualizar_search_vector()
RETURNS TRIGGER AS $$
DECLARE
    v_codigo_expediente TEXT;
    v_asunto_expediente TEXT;
    v_numero_documento  TEXT;
    v_titulo_documento  TEXT;
BEGIN
    SELECT
        e.codigo_expediente,
        e.asunto,
        d.numero_documento,
        d.titulo
    INTO
        v_codigo_expediente,
        v_asunto_expediente,
        v_numero_documento,
        v_titulo_documento
    FROM documentos d
    INNER JOIN expedientes e ON e.id = d.expediente_id
    WHERE d.id = NEW.documento_id;

    NEW.search_vector :=
        setweight(
            to_tsvector(
                'spanish',
                unaccent(
                    COALESCE(v_codigo_expediente, '') || ' ' || COALESCE(v_numero_documento, '')
                )
            ),
            'A'
        ) ||
        setweight(
            to_tsvector(
                'spanish',
                unaccent(
                    COALESCE(v_titulo_documento, '') || ' ' || COALESCE(v_asunto_expediente, '')
                )
            ),
            'B'
        ) ||
        setweight(
            to_tsvector(
                'spanish',
                unaccent(COALESCE(NEW.texto_extraido, ''))
            ),
            'C'
        );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_actualizar_search_vector ON documento_contenido_fts;

CREATE TRIGGER trg_actualizar_search_vector
BEFORE INSERT OR UPDATE OF texto_extraido
ON documento_contenido_fts
FOR EACH ROW
EXECUTE FUNCTION fn_actualizar_search_vector();

-- 3. Índices GIN (Full-Text Search y Trigramas)
CREATE INDEX IF NOT EXISTS idx_fts_search_vector
    ON documento_contenido_fts USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_expedientes_asunto_trgm
    ON expedientes USING GIN (asunto gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_documentos_titulo_trgm
    ON documentos USING GIN (titulo gin_trgm_ops);

-- 4. Índices B-Tree Operativos
CREATE INDEX IF NOT EXISTS idx_expedientes_anio_estado_activo
    ON expedientes (anio, estado)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_documentos_hash_sha256
    ON documentos (hash_sha256);

CREATE INDEX IF NOT EXISTS idx_documentos_estado_indexacion
    ON documentos (estado_indexacion);

CREATE INDEX IF NOT EXISTS idx_usuario_departamento_depto_id
    ON usuario_departamento (departamento_id);

CREATE INDEX IF NOT EXISTS idx_expediente_departamento_depto_id
    ON expediente_departamento (departamento_id);

CREATE INDEX IF NOT EXISTS idx_documento_departamento_depto_id
    ON documento_departamento (departamento_id);

CREATE INDEX IF NOT EXISTS idx_auditoria_eventos_creado_en_desc
    ON auditoria_eventos (creado_en DESC);
