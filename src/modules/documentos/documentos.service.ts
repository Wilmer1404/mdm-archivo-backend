import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EstadoIndexacion, NivelAccesoDocumento } from '@prisma/client';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { AccessControlService } from '../../common/security/access-control.service';
import { EnvConfig } from '../../config/env.validation';
import { FileHashService } from '../../infrastructure/storage/file-hash.service';
import { FileSignatureValidator } from '../../infrastructure/storage/file-signature.validator';
import { IStorageAdapter, STORAGE_ADAPTER } from '../../infrastructure/storage/storage.interface';
import {
  IIndexQueueAdapter,
  INDEX_QUEUE_ADAPTER,
} from '../../infrastructure/ocr/queue/index-queue.interface';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { DocumentosRepository } from './documentos.repository';
import {
  QueryUrlSeguraDto,
  UpdateDocumentoDepartamentosDto,
  UploadDocumentosDto,
  UploadVersionDto,
} from './dto/documento.dto';
import {
  DocumentoResponse,
  DocumentosMapper,
  DocumentoTextoOcrResponse,
  DocumentoVersionResponse,
  UploadDocumentosResult,
  UploadDuplicadoItem,
  UploadErrorItem,
  UrlSeguraResponse,
} from './mappers/documentos.mapper';

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function sanitizeHeaderFilename(filename: string): string {
  return filename.replace(/[\r\n"\\]/g, '_');
}

function deriveTitleFromFilename(originalname: string): string {
  const ext = extname(originalname);
  const base = basename(originalname, ext).trim();
  return (base.length > 0 ? base : originalname).slice(0, 300);
}

@Injectable()
export class DocumentosService {
  private readonly logger = new Logger(DocumentosService.name);
  private readonly defaultBucket: string;
  private readonly presignedExpiresSeconds: number;
  private readonly ocrMaxAttempts: number;

  constructor(
    private readonly documentosRepository: DocumentosRepository,
    private readonly accessControlService: AccessControlService,
    private readonly auditoriaService: AuditoriaService,
    @Inject(STORAGE_ADAPTER) private readonly storageAdapter: IStorageAdapter,
    @Inject(INDEX_QUEUE_ADAPTER) private readonly indexQueueAdapter: IIndexQueueAdapter,
    private readonly fileHashService: FileHashService,
    private readonly fileSignatureValidator: FileSignatureValidator,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {
    this.defaultBucket = this.configService.get('MINIO_BUCKET', { infer: true });
    this.presignedExpiresSeconds = this.configService.get('PRESIGNED_URL_EXPIRES_SECONDS', {
      infer: true,
    });
    this.ocrMaxAttempts = this.configService.get('OCR_MAX_ATTEMPTS', { infer: true });
  }

  async subirDocumentos(
    expedienteId: string,
    files: Express.Multer.File[],
    dto: UploadDocumentosDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<UploadDocumentosResult> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Debe adjuntar al menos un archivo en el campo "files"');
    }

    await this.accessControlService.assertExpedienteAccess(actor, expedienteId, 'WRITE');

    const expediente = await this.documentosRepository.findExpedienteHeader(expedienteId);
    if (!expediente) {
      throw new NotFoundException(`Expediente con ID ${expedienteId} no encontrado`);
    }

    let requiereOcr = true;
    const tipoDocumentoId = dto.tipoDocumentoId ?? null;
    if (tipoDocumentoId !== null) {
      const tipo = await this.documentosRepository.findTipoDocumentoById(tipoDocumentoId);
      if (!tipo || !tipo.activo) {
        throw new BadRequestException(
          `El tipo de documento con ID ${tipoDocumentoId} no existe o está inactivo`,
        );
      }
      requiereOcr = tipo.requiereOcr;
    }

    const departamentosIds = dto.departamentosIds
      ? Array.from(new Set(dto.departamentosIds))
      : [];
    if (departamentosIds.length > 0) {
      await this.validarDepartamentosActivos(departamentosIds);
    }

    const estadoIndexacion = requiereOcr
      ? EstadoIndexacion.PENDIENTE
      : EstadoIndexacion.NO_APLICA;
    const fechaEmision = dto.fechaEmision ? new Date(dto.fechaEmision) : null;
    const isSingle = files.length === 1;

    const aceptados: DocumentoResponse[] = [];
    const duplicados: UploadDuplicadoItem[] = [];
    const errores: UploadErrorItem[] = [];
    const seenHashesInBatch = new Map<string, string>();

    for (const file of files) {
      let validated: ReturnType<FileSignatureValidator['validate']>;
      try {
        validated = this.fileSignatureValidator.validate(file);
      } catch (error: unknown) {
        if (isSingle) {
          throw error;
        }
        errores.push({
          nombreOriginal: file.originalname,
          motivo: error instanceof Error ? error.message : 'Archivo inválido',
        });
        continue;
      }

      const hashSha256 = this.fileHashService.computeSha256(file.buffer);

      const batchDuplicateDocId = seenHashesInBatch.get(hashSha256);
      if (batchDuplicateDocId) {
        duplicados.push({
          nombreOriginal: file.originalname,
          hashSha256,
          documentoExistenteId: batchDuplicateDocId,
          motivo: 'Archivo duplicado dentro del mismo lote de carga',
        });
        continue;
      }

      const existing = await this.documentosRepository.findByExpedienteAndHash(
        expedienteId,
        hashSha256,
      );
      if (existing) {
        const message = `El archivo '${file.originalname}' ya existe en este expediente (duplicado SHA-256 del documento '${existing.titulo}', ID: ${existing.id})`;
        if (isSingle) {
          throw new ConflictException({
            message,
            documentoExistente: {
              id: existing.id,
              titulo: existing.titulo,
              nombreOriginal: existing.nombreOriginal,
              hashSha256,
            },
          });
        }
        duplicados.push({
          nombreOriginal: file.originalname,
          hashSha256,
          documentoExistenteId: existing.id,
          motivo: message,
        });
        continue;
      }

      const codigoSafe = sanitizeSegment(expediente.codigoExpediente);
      const objetoKeyMinio = `${expediente.anio}/${codigoSafe}/${randomUUID()}.${validated.extension}`;
      const tituloFinal =
        isSingle && dto.titulo ? dto.titulo : deriveTitleFromFilename(file.originalname);

      await this.storageAdapter.putObject({
        bucket: this.defaultBucket,
        key: objetoKeyMinio,
        body: file.buffer,
        contentType: validated.mimeType,
        contentLength: validated.sizeBytes,
      });

      try {
        const created = await this.documentosRepository.createWithInitialVersion({
          expedienteId,
          loteId: expediente.loteId,
          tipoDocumentoId,
          numeroDocumento: dto.numeroDocumento ?? null,
          titulo: tituloFinal,
          nombreOriginal: file.originalname.slice(0, 255),
          extension: validated.extension,
          mimeType: validated.mimeType,
          tamanoBytes: BigInt(validated.sizeBytes),
          bucketMinio: this.defaultBucket,
          objetoKeyMinio,
          hashSha256,
          estadoIndexacion,
          fechaEmision,
          subidoPorId: actor.id,
          departamentosIds,
        });

        seenHashesInBatch.set(hashSha256, created.id);

        if (created.estadoIndexacion === EstadoIndexacion.PENDIENTE) {
          await this.encolarDocumentoOcr(created.id, created.versionActual);
        }

        aceptados.push(DocumentosMapper.toResponse(created));

        await this.auditoriaService.registrar({
          usuarioId: actor.id,
          departamentoId: actor.departamentos[0]?.id ?? null,
          accion: 'SUBIR_DOCUMENTO',
          entidadTipo: 'Documento',
          entidadId: created.id,
          detalleJson: {
            expedienteId,
            codigoExpediente: expediente.codigoExpediente,
            nombreOriginal: created.nombreOriginal,
            extension: created.extension,
            tamanoBytes: Number(created.tamanoBytes),
            hashSha256: created.hashSha256,
            estadoIndexacion: created.estadoIndexacion,
          },
          ipOrigen: meta.ipOrigen,
          userAgent: meta.userAgent,
        });
      } catch (error: unknown) {
        await this.rollbackMinioObject(this.defaultBucket, objetoKeyMinio);
        if (isSingle) {
          throw error;
        }
        errores.push({
          nombreOriginal: file.originalname,
          motivo: error instanceof Error ? error.message : 'Error registrando documento en BD',
        });
      }
    }

    return { aceptados, duplicados, errores };
  }

  async obtenerPorId(id: string, actor: AuthenticatedUser): Promise<DocumentoResponse> {
    await this.accessControlService.assertDocumentoAccess(
      actor,
      id,
      NivelAccesoDocumento.LECTURA,
    );

    const record = await this.documentosRepository.findByIdDetail(id);
    if (!record) {
      throw new NotFoundException(`Documento con ID ${id} no encontrado`);
    }

    return DocumentosMapper.toResponse(record);
  }

  async subirNuevaVersion(
    documentoId: string,
    file: Express.Multer.File | undefined,
    dto: UploadVersionDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DocumentoResponse> {
    if (!file) {
      throw new BadRequestException('Debe adjuntar el archivo de la nueva versión en el campo "file"');
    }

    await this.accessControlService.assertDocumentoAccess(
      actor,
      documentoId,
      NivelAccesoDocumento.EDICION,
    );

    const actual = await this.documentosRepository.findByIdWithExpedienteHeader(documentoId);
    if (!actual) {
      throw new NotFoundException(`Documento con ID ${documentoId} no encontrado`);
    }

    const validated = this.fileSignatureValidator.validate(file);
    const hashSha256 = this.fileHashService.computeSha256(file.buffer);

    if (hashSha256 === actual.hashSha256) {
      throw new ConflictException(
        'El archivo subido es idéntico (SHA-256) a la versión actual del documento',
      );
    }

    const duplicadoEnExpediente = await this.documentosRepository.findByExpedienteAndHash(
      actual.expedienteId,
      hashSha256,
    );
    if (duplicadoEnExpediente && duplicadoEnExpediente.id !== documentoId) {
      throw new ConflictException(
        `Ya existe otro documento en el expediente con el mismo contenido SHA-256 ('${duplicadoEnExpediente.titulo}')`,
      );
    }

    const nuevaVersion = actual.versionActual + 1;
    const codigoSafe = sanitizeSegment(actual.expediente.codigoExpediente);
    const objetoKeyMinio = `${actual.expediente.anio}/${codigoSafe}/versions/${documentoId}_v${nuevaVersion}_${randomUUID()}.${validated.extension}`;

    const requiereOcr = actual.tipoDocumento ? actual.tipoDocumento.requiereOcr : true;
    const estadoIndexacion = requiereOcr
      ? EstadoIndexacion.PENDIENTE
      : EstadoIndexacion.NO_APLICA;

    await this.storageAdapter.putObject({
      bucket: actual.bucketMinio,
      key: objetoKeyMinio,
      body: file.buffer,
      contentType: validated.mimeType,
      contentLength: validated.sizeBytes,
    });

    try {
      const actualizado = await this.documentosRepository.addNewVersion({
        documentoId,
        nuevaVersion,
        objetoKeyMinio,
        hashSha256,
        tamanoBytes: BigInt(validated.sizeBytes),
        nombreOriginal: file.originalname.slice(0, 255),
        extension: validated.extension,
        mimeType: validated.mimeType,
        estadoIndexacion,
        motivoCambio: dto.motivoCambio,
        subidoPorId: actor.id,
      });

      if (actualizado.estadoIndexacion === EstadoIndexacion.PENDIENTE) {
        await this.encolarDocumentoOcr(actualizado.id, actualizado.versionActual);
      }

      await this.auditoriaService.registrar({
        usuarioId: actor.id,
        departamentoId: actor.departamentos[0]?.id ?? null,
        accion: 'NUEVA_VERSION_DOCUMENTO',
        entidadTipo: 'Documento',
        entidadId: actualizado.id,
        detalleJson: {
          versionAnterior: actual.versionActual,
          versionNueva: nuevaVersion,
          motivoCambio: dto.motivoCambio,
          hashSha256,
          tamanoBytes: validated.sizeBytes,
        },
        ipOrigen: meta.ipOrigen,
        userAgent: meta.userAgent,
      });

      return DocumentosMapper.toResponse(actualizado);
    } catch (error: unknown) {
      await this.rollbackMinioObject(actual.bucketMinio, objetoKeyMinio);
      throw error;
    }
  }

  async listarVersiones(
    documentoId: string,
    actor: AuthenticatedUser,
  ): Promise<DocumentoVersionResponse[]> {
    await this.accessControlService.assertDocumentoAccess(
      actor,
      documentoId,
      NivelAccesoDocumento.LECTURA,
    );

    const versiones = await this.documentosRepository.findVersiones(documentoId);
    return versiones.map((v) => DocumentosMapper.toVersionResponse(v));
  }

  async obtenerTextoOcr(
    documentoId: string,
    actor: AuthenticatedUser,
  ): Promise<DocumentoTextoOcrResponse> {
    await this.accessControlService.assertDocumentoAccess(
      actor,
      documentoId,
      NivelAccesoDocumento.LECTURA,
    );

    const record = await this.documentosRepository.findTextoOcrByDocumentoId(documentoId);
    if (!record) {
      throw new NotFoundException(`Documento con ID ${documentoId} no encontrado`);
    }

    return {
      documentoId: record.id,
      estadoIndexacion: record.estadoIndexacion,
      textoExtraido: record.contenidoFts?.textoExtraido ?? '',
      metodoExtraccion: record.contenidoFts?.metodoExtraccion ?? null,
      confianzaOcr:
        record.contenidoFts?.confianzaOcr !== null &&
        record.contenidoFts?.confianzaOcr !== undefined
          ? Number(record.contenidoFts.confianzaOcr)
          : null,
      idiomaDetectado: record.contenidoFts?.idiomaDetectado ?? null,
      procesadoEn: record.contenidoFts?.procesadoEn
        ? record.contenidoFts.procesadoEn.toISOString()
        : null,
    };
  }

  async generarUrlSegura(
    documentoId: string,
    query: QueryUrlSeguraDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<UrlSeguraResponse> {
    if (
      query.modo === 'descargar' &&
      actor.rolCodigo !== 'ADMIN' &&
      !actor.permisos.includes('documentos.descargar')
    ) {
      throw new ForbiddenException(
        'No cuenta con el permiso documentos.descargar para descargar archivos originales',
      );
    }

    const requiredLevel =
      query.modo === 'descargar'
        ? NivelAccesoDocumento.DESCARGA
        : NivelAccesoDocumento.LECTURA;

    await this.accessControlService.assertDocumentoAccess(actor, documentoId, requiredLevel);

    const documento = await this.documentosRepository.findByIdDetail(documentoId);
    if (!documento) {
      throw new NotFoundException(`Documento con ID ${documentoId} no encontrado`);
    }

    let targetKey = documento.objetoKeyMinio;
    let targetVersion = documento.versionActual;

    if (query.version !== undefined) {
      const versionRecord = await this.documentosRepository.findVersionEspecifica(
        documentoId,
        query.version,
      );
      if (!versionRecord) {
        throw new NotFoundException(
          `La versión v${query.version} no existe para el documento ${documentoId}`,
        );
      }
      targetKey = versionRecord.objetoKeyMinio;
      targetVersion = versionRecord.numeroVersion;
    }

    const dispositionType = query.modo === 'descargar' ? 'attachment' : 'inline';
    const safeFilename = sanitizeHeaderFilename(documento.nombreOriginal);

    const url = await this.storageAdapter.getPresignedUrl({
      bucket: documento.bucketMinio,
      key: targetKey,
      expiresInSeconds: this.presignedExpiresSeconds,
      contentDisposition: `${dispositionType}; filename="${safeFilename}"`,
      contentType: documento.mimeType,
    });

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: query.modo === 'descargar' ? 'DESCARGAR_DOCUMENTO' : 'PREVISUALIZAR_DOCUMENTO',
      entidadTipo: 'Documento',
      entidadId: documento.id,
      detalleJson: {
        expedienteId: documento.expedienteId,
        modo: query.modo,
        version: targetVersion,
        nombreOriginal: documento.nombreOriginal,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      url,
      expiresInSeconds: this.presignedExpiresSeconds,
      nombreOriginal: documento.nombreOriginal,
      mimeType: documento.mimeType,
      modo: query.modo,
      version: targetVersion,
    };
  }

  async actualizarAccesoDepartamentos(
    documentoId: string,
    dto: UpdateDocumentoDepartamentosDto,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<DocumentoResponse> {
    await this.accessControlService.assertDocumentoAccess(
      actor,
      documentoId,
      NivelAccesoDocumento.EDICION,
    );

    const ids = dto.departamentos.map((d) => d.departamentoId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('La lista de departamentos contiene IDs duplicados');
    }

    if (ids.length > 0) {
      await this.validarDepartamentosActivos(ids);
    }

    const actualizado = await this.documentosRepository.replaceDocumentoDepartamentos(
      documentoId,
      dto.departamentos,
      actor.id,
    );

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ACTUALIZAR_ACCESO_DOCUMENTO',
      entidadTipo: 'Documento',
      entidadId: documentoId,
      detalleJson: {
        heredaExpedientePadre: dto.departamentos.length === 0,
        departamentos: dto.departamentos.map((d) => ({
          departamentoId: d.departamentoId,
          nivelAcceso: d.nivelAcceso,
        })),
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return DocumentosMapper.toResponse(actualizado);
  }

  async eliminar(
    documentoId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ id: string; eliminado: boolean }> {
    await this.accessControlService.assertDocumentoAccess(
      actor,
      documentoId,
      NivelAccesoDocumento.EDICION,
    );

    await this.documentosRepository.softDelete(documentoId);

    await this.auditoriaService.registrar({
      usuarioId: actor.id,
      departamentoId: actor.departamentos[0]?.id ?? null,
      accion: 'ELIMINAR_DOCUMENTO',
      entidadTipo: 'Documento',
      entidadId: documentoId,
      detalleJson: {
        borradoLogico: true,
        binarioConservadoEnMinio: true,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return { id: documentoId, eliminado: true };
  }

  private async validarDepartamentosActivos(ids: number[]): Promise<void> {
    const encontrados = await this.documentosRepository.findDepartamentosByIds(ids);
    const map = new Map(encontrados.map((d) => [d.id, d]));

    for (const id of ids) {
      const depto = map.get(id);
      if (!depto) {
        throw new BadRequestException(`El departamento con ID ${id} no existe`);
      }
      if (!depto.activo) {
        throw new BadRequestException(`El departamento '${depto.sigla}' está inactivo`);
      }
    }
  }

  private async encolarDocumentoOcr(documentoId: string, version: number): Promise<void> {
    const cola = await this.documentosRepository.createColaIndexacion(
      documentoId,
      this.ocrMaxAttempts,
    );

    try {
      const jobId = await this.indexQueueAdapter.enqueueDocument({
        documentoId,
        version,
        colaId: cola.id,
      });
      await this.documentosRepository.updateColaJobId(cola.id, jobId);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `No se pudo encolar documento ${documentoId} v${version} en BullMQ (quedará disponible para reprocesamiento manual): ${reason}`,
      );
      await this.documentosRepository.markColaEnqueueFailed(cola.id, reason);
    }
  }

  private async rollbackMinioObject(bucket: string, key: string): Promise<void> {
    try {
      await this.storageAdapter.deleteObject(bucket, key);
    } catch (cleanupError: unknown) {
      const msg = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
      this.logger.error(`Error compensando objeto huérfano en MinIO (${bucket}/${key}): ${msg}`);
    }
  }
}
