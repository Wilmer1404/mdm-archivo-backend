-- CreateEnum
CREATE TYPE "PlataformaToken" AS ENUM ('WEB', 'ANDROID', 'IOS');

-- CreateEnum
CREATE TYPE "TipoPersona" AS ENUM ('NATURAL', 'JURIDICA', 'ENTIDAD');

-- CreateEnum
CREATE TYPE "TipoDocumentoIdentidad" AS ENUM ('DNI', 'RUC', 'CE', 'PASAPORTE');

-- CreateEnum
CREATE TYPE "EstadoLote" AS ENUM ('ABIERTO', 'EN_PROCESO', 'CERRADO', 'VERIFICADO');

-- CreateEnum
CREATE TYPE "PrioridadExpediente" AS ENUM ('BAJA', 'NORMAL', 'ALTA', 'URGENTE');

-- CreateEnum
CREATE TYPE "EstadoExpediente" AS ENUM ('REGISTRADO', 'EN_TRAMITE', 'OBSERVADO', 'APROBADO', 'ARCHIVADO', 'ANULADO');

-- CreateEnum
CREATE TYPE "NivelConfidencialidad" AS ENUM ('PUBLICO', 'INTERNO', 'RESERVADO', 'CONFIDENCIAL');

-- CreateEnum
CREATE TYPE "EstadoIndexacion" AS ENUM ('PENDIENTE', 'PROCESANDO', 'INDEXADO', 'ERROR', 'NO_APLICA');

-- CreateEnum
CREATE TYPE "TipoVinculoDepartamento" AS ENUM ('PROPIETARIO', 'ASIGNADO', 'COPIA', 'CONSULTA');

-- CreateEnum
CREATE TYPE "NivelAccesoDocumento" AS ENUM ('LECTURA', 'DESCARGA', 'EDICION');

-- CreateEnum
CREATE TYPE "EstadoDerivacion" AS ENUM ('ENVIADO', 'RECIBIDO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "MetodoExtraccion" AS ENUM ('TIKA_NATIVO', 'TESSERACT_OCR', 'HIBRIDO');

-- CreateEnum
CREATE TYPE "EstadoColaIndexacion" AS ENUM ('EN_COLA', 'PROCESANDO', 'COMPLETADO', 'FALLIDO', 'REINTENTANDO');

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(50) NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permisos" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(80) NOT NULL,
    "modulo" VARCHAR(50) NOT NULL,
    "descripcion" TEXT,

    CONSTRAINT "permisos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rol_permiso" (
    "rol_id" INTEGER NOT NULL,
    "permiso_id" INTEGER NOT NULL,

    CONSTRAINT "rol_permiso_pkey" PRIMARY KEY ("rol_id","permiso_id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "rol_id" INTEGER NOT NULL,
    "dni" CHAR(8) NOT NULL,
    "nombres" VARCHAR(120) NOT NULL,
    "apellidos" VARCHAR(120) NOT NULL,
    "correo" VARCHAR(150) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "cargo" VARCHAR(120),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ultimo_acceso" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones_tokens" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "plataforma" "PlataformaToken" NOT NULL,
    "dispositivo_info" VARCHAR(255),
    "ip_origen" VARCHAR(45),
    "expira_en" TIMESTAMP(3) NOT NULL,
    "revocado" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesiones_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departamentos" (
    "id" SERIAL NOT NULL,
    "padre_id" INTEGER,
    "sigla" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "departamentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario_departamento" (
    "usuario_id" UUID NOT NULL,
    "departamento_id" INTEGER NOT NULL,
    "es_jefe_area" BOOLEAN NOT NULL DEFAULT false,
    "asignado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_departamento_pkey" PRIMARY KEY ("usuario_id","departamento_id")
);

-- CreateTable
CREATE TABLE "administrados" (
    "id" UUID NOT NULL,
    "tipo_persona" "TipoPersona" NOT NULL,
    "tipo_documento" "TipoDocumentoIdentidad" NOT NULL,
    "numero_documento" VARCHAR(20) NOT NULL,
    "nombre_razon_social" VARCHAR(250) NOT NULL,
    "telefono" VARCHAR(30),
    "correo" VARCHAR(150),
    "direccion" VARCHAR(300),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrados_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_documento" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "requiere_ocr" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tipos_documento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etiquetas" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "color_hex" CHAR(7) NOT NULL DEFAULT '#1E3A8A',

    CONSTRAINT "etiquetas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotes_digitalizacion" (
    "id" UUID NOT NULL,
    "codigo_lote" VARCHAR(50) NOT NULL,
    "anio_documental" SMALLINT NOT NULL,
    "departamento_id" INTEGER,
    "ubicacion_fisica" VARCHAR(255),
    "total_estimado" INTEGER NOT NULL DEFAULT 0,
    "total_procesado" INTEGER NOT NULL DEFAULT 0,
    "estado" "EstadoLote" NOT NULL DEFAULT 'ABIERTO',
    "responsable_id" UUID NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerrado_en" TIMESTAMP(3),

    CONSTRAINT "lotes_digitalizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expedientes" (
    "id" UUID NOT NULL,
    "codigo_expediente" VARCHAR(50) NOT NULL,
    "anio" SMALLINT NOT NULL,
    "asunto" VARCHAR(500) NOT NULL,
    "descripcion" TEXT,
    "administrado_id" UUID,
    "lote_id" UUID,
    "prioridad" "PrioridadExpediente" NOT NULL DEFAULT 'NORMAL',
    "estado" "EstadoExpediente" NOT NULL DEFAULT 'REGISTRADO',
    "nivel_confidencialidad" "NivelConfidencialidad" NOT NULL DEFAULT 'INTERNO',
    "folios_totales" INTEGER NOT NULL DEFAULT 0,
    "fecha_documento_origen" DATE,
    "registrado_por_id" UUID NOT NULL,
    "actualizado_por_id" UUID,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "expedientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expediente_etiqueta" (
    "expediente_id" UUID NOT NULL,
    "etiqueta_id" INTEGER NOT NULL,

    CONSTRAINT "expediente_etiqueta_pkey" PRIMARY KEY ("expediente_id","etiqueta_id")
);

-- CreateTable
CREATE TABLE "documentos" (
    "id" UUID NOT NULL,
    "expediente_id" UUID NOT NULL,
    "tipo_documento_id" INTEGER,
    "numero_documento" VARCHAR(80),
    "titulo" VARCHAR(300) NOT NULL,
    "nombre_original" VARCHAR(255) NOT NULL,
    "extension" VARCHAR(15) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "tamano_bytes" BIGINT NOT NULL,
    "bucket_minio" VARCHAR(100) NOT NULL DEFAULT 'marcona-archivo',
    "objeto_key_minio" VARCHAR(500) NOT NULL,
    "hash_sha256" CHAR(64) NOT NULL,
    "numero_paginas" INTEGER,
    "version_actual" SMALLINT NOT NULL DEFAULT 1,
    "estado_indexacion" "EstadoIndexacion" NOT NULL DEFAULT 'PENDIENTE',
    "fecha_emision" DATE,
    "subido_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento_versiones" (
    "id" UUID NOT NULL,
    "documento_id" UUID NOT NULL,
    "numero_version" SMALLINT NOT NULL,
    "objeto_key_minio" VARCHAR(500) NOT NULL,
    "hash_sha256" CHAR(64) NOT NULL,
    "tamano_bytes" BIGINT NOT NULL,
    "motivo_cambio" TEXT,
    "subido_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documento_versiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expediente_departamento" (
    "expediente_id" UUID NOT NULL,
    "departamento_id" INTEGER NOT NULL,
    "tipo_vinculo" "TipoVinculoDepartamento" NOT NULL,
    "puede_editar" BOOLEAN NOT NULL DEFAULT false,
    "asignado_por_id" UUID,
    "asignado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expediente_departamento_pkey" PRIMARY KEY ("expediente_id","departamento_id")
);

-- CreateTable
CREATE TABLE "documento_departamento" (
    "documento_id" UUID NOT NULL,
    "departamento_id" INTEGER NOT NULL,
    "nivel_acceso" "NivelAccesoDocumento" NOT NULL,
    "asignado_por_id" UUID,
    "asignado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documento_departamento_pkey" PRIMARY KEY ("documento_id","departamento_id")
);

-- CreateTable
CREATE TABLE "expediente_derivaciones" (
    "id" UUID NOT NULL,
    "expediente_id" UUID NOT NULL,
    "departamento_origen_id" INTEGER NOT NULL,
    "departamento_destino_id" INTEGER NOT NULL,
    "usuario_envia_id" UUID NOT NULL,
    "usuario_recibe_id" UUID,
    "observacion" TEXT,
    "fecha_envio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_recepcion" TIMESTAMP(3),
    "estado" "EstadoDerivacion" NOT NULL DEFAULT 'ENVIADO',

    CONSTRAINT "expediente_derivaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento_contenido_fts" (
    "documento_id" UUID NOT NULL,
    "texto_extraido" TEXT NOT NULL DEFAULT '',
    "search_vector" tsvector,
    "metodo_extraccion" "MetodoExtraccion" NOT NULL,
    "confianza_ocr" DECIMAL(5,2),
    "idioma_detectado" VARCHAR(15) NOT NULL DEFAULT 'spa',
    "procesado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documento_contenido_fts_pkey" PRIMARY KEY ("documento_id")
);

-- CreateTable
CREATE TABLE "cola_indexacion" (
    "id" UUID NOT NULL,
    "documento_id" UUID NOT NULL,
    "job_id_bullmq" VARCHAR(100),
    "estado" "EstadoColaIndexacion" NOT NULL DEFAULT 'EN_COLA',
    "intentos" SMALLINT NOT NULL DEFAULT 0,
    "max_intentos" SMALLINT NOT NULL DEFAULT 3,
    "mensaje_error" TEXT,
    "duracion_ms" INTEGER,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cola_indexacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria_eventos" (
    "id" BIGSERIAL NOT NULL,
    "usuario_id" UUID,
    "departamento_id" INTEGER,
    "accion" VARCHAR(60) NOT NULL,
    "entidad_tipo" VARCHAR(50) NOT NULL,
    "entidad_id" VARCHAR(64),
    "detalle_json" JSONB,
    "ip_origen" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_eventos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_codigo_key" ON "roles"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "permisos_codigo_key" ON "permisos"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_dni_key" ON "usuarios"("dni");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "sesiones_tokens_refresh_token_hash_key" ON "sesiones_tokens"("refresh_token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "departamentos_sigla_key" ON "departamentos"("sigla");

-- CreateIndex
CREATE UNIQUE INDEX "administrados_tipo_documento_numero_documento_key" ON "administrados"("tipo_documento", "numero_documento");

-- CreateIndex
CREATE UNIQUE INDEX "tipos_documento_codigo_key" ON "tipos_documento"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "etiquetas_nombre_key" ON "etiquetas"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "lotes_digitalizacion_codigo_lote_key" ON "lotes_digitalizacion"("codigo_lote");

-- CreateIndex
CREATE UNIQUE INDEX "expedientes_codigo_expediente_key" ON "expedientes"("codigo_expediente");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_objeto_key_minio_key" ON "documentos"("objeto_key_minio");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_expediente_id_hash_sha256_key" ON "documentos"("expediente_id", "hash_sha256");

-- CreateIndex
CREATE UNIQUE INDEX "documento_versiones_documento_id_numero_version_key" ON "documento_versiones"("documento_id", "numero_version");

-- AddForeignKey
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_permiso_id_fkey" FOREIGN KEY ("permiso_id") REFERENCES "permisos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_tokens" ADD CONSTRAINT "sesiones_tokens_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departamentos" ADD CONSTRAINT "departamentos_padre_id_fkey" FOREIGN KEY ("padre_id") REFERENCES "departamentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_departamento" ADD CONSTRAINT "usuario_departamento_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_departamento" ADD CONSTRAINT "usuario_departamento_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotes_digitalizacion" ADD CONSTRAINT "lotes_digitalizacion_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotes_digitalizacion" ADD CONSTRAINT "lotes_digitalizacion_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expedientes" ADD CONSTRAINT "expedientes_administrado_id_fkey" FOREIGN KEY ("administrado_id") REFERENCES "administrados"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expedientes" ADD CONSTRAINT "expedientes_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "lotes_digitalizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expedientes" ADD CONSTRAINT "expedientes_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expedientes" ADD CONSTRAINT "expedientes_actualizado_por_id_fkey" FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_etiqueta" ADD CONSTRAINT "expediente_etiqueta_expediente_id_fkey" FOREIGN KEY ("expediente_id") REFERENCES "expedientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_etiqueta" ADD CONSTRAINT "expediente_etiqueta_etiqueta_id_fkey" FOREIGN KEY ("etiqueta_id") REFERENCES "etiquetas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_expediente_id_fkey" FOREIGN KEY ("expediente_id") REFERENCES "expedientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_tipo_documento_id_fkey" FOREIGN KEY ("tipo_documento_id") REFERENCES "tipos_documento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_subido_por_id_fkey" FOREIGN KEY ("subido_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_versiones" ADD CONSTRAINT "documento_versiones_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_versiones" ADD CONSTRAINT "documento_versiones_subido_por_id_fkey" FOREIGN KEY ("subido_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_departamento" ADD CONSTRAINT "expediente_departamento_expediente_id_fkey" FOREIGN KEY ("expediente_id") REFERENCES "expedientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_departamento" ADD CONSTRAINT "expediente_departamento_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_departamento" ADD CONSTRAINT "expediente_departamento_asignado_por_id_fkey" FOREIGN KEY ("asignado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_departamento" ADD CONSTRAINT "documento_departamento_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_departamento" ADD CONSTRAINT "documento_departamento_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_departamento" ADD CONSTRAINT "documento_departamento_asignado_por_id_fkey" FOREIGN KEY ("asignado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_derivaciones" ADD CONSTRAINT "expediente_derivaciones_expediente_id_fkey" FOREIGN KEY ("expediente_id") REFERENCES "expedientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_derivaciones" ADD CONSTRAINT "expediente_derivaciones_departamento_origen_id_fkey" FOREIGN KEY ("departamento_origen_id") REFERENCES "departamentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_derivaciones" ADD CONSTRAINT "expediente_derivaciones_departamento_destino_id_fkey" FOREIGN KEY ("departamento_destino_id") REFERENCES "departamentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_derivaciones" ADD CONSTRAINT "expediente_derivaciones_usuario_envia_id_fkey" FOREIGN KEY ("usuario_envia_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente_derivaciones" ADD CONSTRAINT "expediente_derivaciones_usuario_recibe_id_fkey" FOREIGN KEY ("usuario_recibe_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_contenido_fts" ADD CONSTRAINT "documento_contenido_fts_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cola_indexacion" ADD CONSTRAINT "cola_indexacion_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_eventos" ADD CONSTRAINT "auditoria_eventos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_eventos" ADD CONSTRAINT "auditoria_eventos_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
