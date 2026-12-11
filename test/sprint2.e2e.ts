import 'dotenv/config';
import assert from 'node:assert/strict';
import { DeleteObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PrismaClient } from '@prisma/client';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000/api/v1';
const DOCS_JSON_URL = process.env.E2E_DOCS_URL ?? 'http://localhost:3000/api/docs-json';
const ADMIN_DNI = '00000001';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'AdminMarcona2026!';
const MINIO_BUCKET = process.env.MINIO_BUCKET ?? 'marcona-archivo';

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  timestamp: string;
  statusCode?: number;
  message?: string | string[];
}

async function apiJson<T = unknown>(
  method: string,
  path: string,
  options?: { token?: string; body?: unknown },
): Promise<{ status: number; body: ApiEnvelope<T> }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'MDM-Sprint2-E2E/1.0',
  };
  if (options?.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const body = (await response.json()) as ApiEnvelope<T>;
  return { status: response.status, body };
}

async function apiForm<T = unknown>(
  method: string,
  path: string,
  formData: FormData,
  token: string,
): Promise<{ status: number; body: ApiEnvelope<T> }> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': 'MDM-Sprint2-E2E/1.0',
    },
    body: formData,
  });

  const body = (await response.json()) as ApiEnvelope<T>;
  return { status: response.status, body };
}

function buildMinimalValidPdf(markerText: string): Buffer {
  const content = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>
endobj
4 0 obj
<< /Length ${markerText.length + 12} >>
stream
BT (${markerText}) Tj ET
endstream
endobj
%%EOF
`;
  return Buffer.from(content, 'utf-8');
}

function buildMinimalValidPng(): Buffer {
  // 1x1 transparent PNG válido con cabecera 89 50 4E 47 0D 0A 1A 0A
  return Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
    'hex',
  );
}

function createS3Client(): S3Client {
  const host = process.env.MINIO_ENDPOINT ?? 'localhost';
  const port = process.env.MINIO_PORT ?? '9000';
  const useSsl = process.env.MINIO_USE_SSL === 'true';
  return new S3Client({
    region: 'us-east-1',
    endpoint: `${useSsl ? 'https' : 'http'}://${host}:${port}`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.MINIO_ROOT_USER ?? 'minioadmin',
      secretAccessKey: process.env.MINIO_ROOT_PASSWORD ?? 'minioadmin_marcona_2026',
    },
  });
}

async function run(): Promise<void> {
  const prisma = new PrismaClient();
  const s3 = createS3Client();
  const testStartTime = new Date();

  let administradoId: string | null = null;
  let etiquetaId: number | null = null;
  let loteId: string | null = null;
  let expedienteId: string | null = null;
  let operadorGrtId: string | null = null;
  const uploadedMinioKeys: string[] = [];

  try {
    console.log('1. Autenticando como ADMIN...');
    const adminLogin = await apiJson<{ accessToken: string }>('POST', '/auth/login', {
      body: {
        dni: ADMIN_DNI,
        password: ADMIN_PASSWORD,
        plataforma: 'WEB',
        dispositivoInfo: 'Sprint2 E2E',
      },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.body.data.accessToken;

    // Obtener departamentos GDU, GAJ, GRT y rol OPERADOR
    const deptosRes = await apiJson<{ id: number; sigla: string }[]>('GET', '/departamentos', {
      token: adminToken,
    });
    assert.equal(deptosRes.status, 200);
    const gdu = deptosRes.body.data.find((d) => d.sigla === 'GDU');
    const gaj = deptosRes.body.data.find((d) => d.sigla === 'GAJ');
    const grt = deptosRes.body.data.find((d) => d.sigla === 'GRT');
    assert.ok(gdu && gaj && grt, 'Deben existir los departamentos GDU, GAJ y GRT');

    const rolesRes = await apiJson<{ id: number; codigo: string }[]>('GET', '/roles', {
      token: adminToken,
    });
    const operadorRole = rolesRes.body.data.find((r) => r.codigo === 'OPERADOR');
    assert.ok(operadorRole, 'Debe existir el rol OPERADOR');

    const tiposRes = await apiJson<{ id: number; codigo: string; requiereOcr: boolean }[]>(
      'GET',
      '/tipos-documento',
      { token: adminToken },
    );
    assert.equal(tiposRes.status, 200);
    const tipoInf = tiposRes.body.data.find((t) => t.codigo === 'INF');
    assert.ok(tipoInf && tipoInf.requiereOcr === true);

    console.log('2. Creando administrado, etiqueta y lote + validando /lotes/resumen-campana...');
    const adminisRes = await apiJson<{ id: string }>('POST', '/administrados', {
      token: adminToken,
      body: {
        tipoPersona: 'JURIDICA',
        tipoDocumento: 'RUC',
        numeroDocumento: '20999888777',
        nombreRazonSocial: 'Consorcio Puerto San Juan E2E S.A.C.',
        telefono: '956000111',
        correo: 'e2e@puertosanjuan.pe',
      },
    });
    assert.equal(adminisRes.status, 201);
    administradoId = adminisRes.body.data.id;

    const etiqRes = await apiJson<{ id: number }>('POST', '/etiquetas', {
      token: adminToken,
      body: {
        nombre: 'Obra Prioritaria E2E',
        colorHex: '#0F766E',
      },
    });
    assert.equal(etiqRes.status, 201);
    etiquetaId = etiqRes.body.data.id;

    const loteRes = await apiJson<{ id: string; codigoLote: string }>('POST', '/lotes', {
      token: adminToken,
      body: {
        codigoLote: 'LOT-2024-GDU-E2E',
        anioDocumental: 2024,
        departamentoId: gdu.id,
        ubicacionFisica: 'Anaquel A-01 / Caja E2E',
        totalEstimado: 10,
      },
    });
    assert.equal(loteRes.status, 201);
    loteId = loteRes.body.data.id;

    const resumenCampanaRes = await apiJson<{
      totalLotes: number;
      totalEstimado: number;
      porAnio: { anioDocumental: number; totalLotes: number }[];
    }>('GET', '/lotes/resumen-campana', { token: adminToken });
    assert.equal(resumenCampanaRes.status, 200);
    assert.ok(resumenCampanaRes.body.data.totalLotes >= 1);
    assert.ok(
      resumenCampanaRes.body.data.porAnio.some((a) => a.anioDocumental === 2024),
      'Resumen campaña debe incluir desglose del año 2024',
    );

    console.log('3. Creando expediente con código autogenerado (GDU Propietario + GAJ Copia)...');
    const expRes = await apiJson<{
      id: string;
      codigoExpediente: string;
      departamentos: { id: number; sigla: string; tipoVinculo: string }[];
      etiquetas: { id: number; nombre: string }[];
    }>('POST', '/expedientes', {
      token: adminToken,
      body: {
        anio: 2026,
        asunto: 'Autorización de Obra Pública Zona Sur Marcona E2E',
        descripcion: 'Expediente generado en prueba E2E del Sprint 2',
        administradoId,
        loteId,
        prioridad: 'ALTA',
        foliosTotales: 18,
        departamentos: [
          { departamentoId: gdu.id, tipoVinculo: 'PROPIETARIO', puedeEditar: true },
          { departamentoId: gaj.id, tipoVinculo: 'COPIA', puedeEditar: false },
        ],
        etiquetasIds: [etiquetaId],
      },
    });
    assert.equal(expRes.status, 201);
    expedienteId = expRes.body.data.id;
    assert.match(
      expRes.body.data.codigoExpediente,
      /^EXP-2026-\d{6}-MDM$/,
      'Debe autogenerar código con formato EXP-2026-000001-MDM',
    );
    assert.equal(expRes.body.data.departamentos.length, 2);
    assert.equal(expRes.body.data.etiquetas.length, 1);

    console.log('4. Verificando Anti-IDOR real con usuario OPERADOR exclusivo de GRT...');
    const opRes = await apiJson<{ id: string }>('POST', '/usuarios', {
      token: adminToken,
      body: {
        dni: '88776655',
        nombres: 'Carlos Alberto',
        apellidos: 'Paredes Soto',
        correo: 'operador.grt.e2e@munimarcona.gob.pe',
        password: 'OperadorGrt2026!',
        rolId: operadorRole.id,
        cargo: 'Operador de Rentas',
        departamentos: [{ departamentoId: grt.id, esJefeArea: false }],
      },
    });
    assert.equal(opRes.status, 201);
    operadorGrtId = opRes.body.data.id;

    const opLogin = await apiJson<{ accessToken: string }>('POST', '/auth/login', {
      body: {
        dni: '88776655',
        password: 'OperadorGrt2026!',
        plataforma: 'WEB',
      },
    });
    assert.equal(opLogin.status, 200);
    const operadorGrtToken = opLogin.body.data.accessToken;

    const forbiddenExpRes = await apiJson('GET', `/expedientes/${expedienteId}`, {
      token: operadorGrtToken,
    });
    assert.equal(
      forbiddenExpRes.status,
      403,
      'OPERADOR de GRT no debe poder acceder a un expediente exclusivo de GDU/GAJ',
    );

    const listExpGrtBefore = await apiJson<{ items: { id: string }[] }>('GET', '/expedientes', {
      token: operadorGrtToken,
    });
    assert.equal(listExpGrtBefore.status, 200);
    assert.equal(
      listExpGrtBefore.body.data.items.some((item) => item.id === expedienteId),
      false,
      'El expediente no debe aparecer en GET /expedientes del operador de GRT',
    );

    console.log('5. Derivando expediente de GDU -> GRT y validando bandeja + recepción...');
    const derivarRes = await apiJson<{ id: string; estado: string }>(
      'POST',
      `/expedientes/${expedienteId}/derivar`,
      {
        token: adminToken,
        body: {
          departamentoOrigenId: gdu.id,
          departamentoDestinoId: grt.id,
          tipoVinculo: 'ASIGNADO',
          puedeEditar: false,
          observacion: 'Se deriva a Rentas para verificación tributaria E2E.',
        },
      },
    );
    assert.equal(derivarRes.status, 201);
    assert.equal(derivarRes.body.data.estado, 'ENVIADO');
    const derivacionId = derivarRes.body.data.id;

    const bandejaGrt = await apiJson<{ items: { id: string; estado: string }[] }>(
      'GET',
      '/derivaciones?bandeja=recibidos',
      { token: operadorGrtToken },
    );
    assert.equal(bandejaGrt.status, 200);
    assert.ok(
      bandejaGrt.body.data.items.some((d) => d.id === derivacionId),
      'GRT debe visualizar la derivación en su bandeja de recibidos',
    );

    const recibirRes = await apiJson<{ estado: string; fechaRecepcion: string | null }>(
      'PATCH',
      `/derivaciones/${derivacionId}/recibir`,
      { token: operadorGrtToken },
    );
    assert.equal(recibirRes.status, 200);
    assert.equal(recibirRes.body.data.estado, 'RECIBIDO');
    assert.ok(recibirRes.body.data.fechaRecepcion, 'Debe registrar fechaRecepcion');

    const allowedExpRes = await apiJson<{ id: string }>('GET', `/expedientes/${expedienteId}`, {
      token: operadorGrtToken,
    });
    assert.equal(
      allowedExpRes.status,
      200,
      'Tras la derivación, el operador de GRT ya puede ver el expediente (200 OK)',
    );

    console.log('6. Subiendo PDF válido y PNG válido a MinIO...');
    const pdfV1Buffer = buildMinimalValidPdf('Informe Tecnico Marcona V1');
    const pngBuffer = buildMinimalValidPng();

    const uploadForm = new FormData();
    uploadForm.append(
      'files',
      new Blob([new Uint8Array(pdfV1Buffer)], { type: 'application/pdf' }),
      'informe-tecnico-v1.pdf',
    );
    uploadForm.append(
      'files',
      new Blob([new Uint8Array(pngBuffer)], { type: 'image/png' }),
      'croquis-obra.png',
    );
    uploadForm.append('tipoDocumentoId', String(tipoInf.id));
    uploadForm.append('numeroDocumento', 'INF-001-2026-GDU');

    const uploadRes = await apiForm<{
      aceptados: {
        id: string;
        extension: string;
        estadoIndexacion: string;
        tamanoBytes: number;
        versionActual: number;
        objetoKeyMinio: string;
      }[];
      duplicados: unknown[];
      errores: unknown[];
    }>('POST', `/expedientes/${expedienteId}/documentos`, uploadForm, adminToken);

    assert.equal(uploadRes.status, 201);
    assert.equal(uploadRes.body.data.aceptados.length, 2, 'Deben aceptarse ambos archivos');
    assert.equal(uploadRes.body.data.duplicados.length, 0);
    assert.equal(uploadRes.body.data.errores.length, 0);

    const pdfDoc = uploadRes.body.data.aceptados.find((d) => d.extension === 'pdf');
    const pngDoc = uploadRes.body.data.aceptados.find((d) => d.extension === 'png');
    assert.ok(pdfDoc && pngDoc);
    assert.equal(pdfDoc.estadoIndexacion, 'PENDIENTE');
    assert.equal(pdfDoc.versionActual, 1);
    assert.equal(typeof pdfDoc.tamanoBytes, 'number', 'tamanoBytes (BigInt) debe serializarse a number');
    assert.equal(pdfDoc.tamanoBytes, pdfV1Buffer.length);
    uploadedMinioKeys.push(pdfDoc.objetoKeyMinio, pngDoc.objetoKeyMinio);

    // Verificar existencia real en MinIO
    for (const key of [pdfDoc.objetoKeyMinio, pngDoc.objetoKeyMinio]) {
      const head = await s3.send(new HeadObjectCommand({ Bucket: MINIO_BUCKET, Key: key }));
      assert.equal(head.$metadata.httpStatusCode, 200, `El objeto ${key} debe existir en MinIO`);
    }

    console.log('7. Verificando rechazo por Magic Bytes con archivo falso malicioso.pdf...');
    const fakePdfForm = new FormData();
    fakePdfForm.append(
      'files',
      new Blob([Buffer.from('#!/bin/sh\necho "script malicioso"\n', 'utf-8')], {
        type: 'application/pdf',
      }),
      'malicioso.pdf',
    );
    const fakePdfRes = await apiForm(
      'POST',
      `/expedientes/${expedienteId}/documentos`,
      fakePdfForm,
      adminToken,
    );
    assert.equal(
      fakePdfRes.status,
      400,
      'Archivo falso con extensión .pdf pero sin magic bytes %PDF- debe devolver 400',
    );

    console.log('8. Verificando deduplicación SHA-256 (409 Conflict)...');
    const dupForm = new FormData();
    dupForm.append(
      'files',
      new Blob([new Uint8Array(pdfV1Buffer)], { type: 'application/pdf' }),
      'copia-identica.pdf',
    );
    const dupRes = await apiForm(
      'POST',
      `/expedientes/${expedienteId}/documentos`,
      dupForm,
      adminToken,
    );
    assert.equal(dupRes.status, 409, 'Subir PDF idéntico SHA-256 debe devolver 409 Conflict');

    console.log('9. Subiendo versión v2 del PDF y verificando historial de versiones...');
    const pdfV2Buffer = buildMinimalValidPdf('Informe Tecnico Marcona V2 FIRMADO DIGITALMENTE');
    const v2Form = new FormData();
    v2Form.append(
      'file',
      new Blob([new Uint8Array(pdfV2Buffer)], { type: 'application/pdf' }),
      'informe-tecnico-v2.pdf',
    );
    v2Form.append('motivoCambio', 'Incorporación de firma digital de Gerencia E2E');

    const v2Res = await apiForm<{
      id: string;
      versionActual: number;
      objetoKeyMinio: string;
      estadoIndexacion: string;
    }>('POST', `/documentos/${pdfDoc.id}/versiones`, v2Form, adminToken);
    assert.equal(v2Res.status, 201);
    assert.equal(v2Res.body.data.versionActual, 2);
    assert.equal(v2Res.body.data.estadoIndexacion, 'PENDIENTE');
    uploadedMinioKeys.push(v2Res.body.data.objetoKeyMinio);

    const versionesRes = await apiJson<{ numeroVersion: number; tamanoBytes: number }[]>(
      'GET',
      `/documentos/${pdfDoc.id}/versiones`,
      { token: adminToken },
    );
    assert.equal(versionesRes.status, 200);
    assert.equal(versionesRes.body.data.length, 2, 'Deben existir 2 versiones registradas');
    assert.equal(versionesRes.body.data[0].numeroVersion, 2);
    assert.equal(versionesRes.body.data[1].numeroVersion, 1);

    console.log('10. Generando URL prefirmada real y validando descarga byte-a-byte con v2...');
    const urlRes = await apiJson<{
      url: string;
      expiresInSeconds: number;
      modo: string;
      version: number;
    }>('GET', `/documentos/${pdfDoc.id}/url-segura?modo=descargar`, { token: adminToken });
    assert.equal(urlRes.status, 200);
    assert.equal(urlRes.body.data.version, 2);
    assert.ok(urlRes.body.data.url.startsWith('http'), 'Debe retornar URL prefirmada válida');

    const downloadResponse = await fetch(urlRes.body.data.url);
    assert.equal(downloadResponse.status, 200, 'Fetch a URL prefirmada de MinIO debe retornar 200');
    const downloadedBytes = Buffer.from(await downloadResponse.arrayBuffer());
    assert.equal(
      Buffer.compare(downloadedBytes, pdfV2Buffer),
      0,
      'Los bytes descargados desde MinIO deben coincidir exactamente con la v2 subida',
    );

    console.log('11. Validando visibilidad granular documento_departamento (GRT bloqueado -> 403)...');
    const restrictRes = await apiJson<{ accesoRestringido: boolean }>(
      'PUT',
      `/documentos/${pdfDoc.id}/departamentos`,
      {
        token: adminToken,
        body: {
          departamentos: [{ departamentoId: gdu.id, nivelAcceso: 'EDICION' }],
        },
      },
    );
    assert.equal(restrictRes.status, 200);
    assert.equal(restrictRes.body.data.accesoRestringido, true);

    const grtBlockedDocRes = await apiJson('GET', `/documentos/${pdfDoc.id}/url-segura`, {
      token: operadorGrtToken,
    });
    assert.equal(
      grtBlockedDocRes.status,
      403,
      'GRT debe recibir 403 al solicitar URL segura de un documento restringido solo a GDU',
    );

    // GRT todavía puede ver el expediente padre (pero el documento restringido no aparece en su lista)
    const expForGrtAfterRestrict = await apiJson<{ documentos: { id: string }[] }>(
      'GET',
      `/expedientes/${expedienteId}`,
      { token: operadorGrtToken },
    );
    assert.equal(expForGrtAfterRestrict.status, 200);
    assert.equal(
      expForGrtAfterRestrict.body.data.documentos.some((d) => d.id === pdfDoc.id),
      false,
      'El documento restringido a GDU no debe listarse en el expediente para GRT',
    );

    console.log('12. Verificando KPIs, auditoría de eventos y Swagger OpenAPI...');
    const kpiRes = await apiJson<{
      totalExpedientesActivos: number;
      totalDocumentos: number;
      documentosIndexados: number;
      documentosPendientesOProcesando: number;
    }>('GET', '/expedientes/resumen-kpi', { token: adminToken });
    assert.equal(kpiRes.status, 200);
    assert.ok(kpiRes.body.data.totalExpedientesActivos >= 1);
    assert.ok(kpiRes.body.data.totalDocumentos >= 2);
    assert.ok(
      kpiRes.body.data.documentosIndexados + kpiRes.body.data.documentosPendientesOProcesando >= 2,
    );

    const auditRes = await apiJson<{ items: { id: string; accion: string }[] }>(
      'GET',
      '/auditoria?limit=50',
      { token: adminToken },
    );
    assert.equal(auditRes.status, 200);
    const acciones = new Set(auditRes.body.data.items.map((item) => item.accion));
    for (const expected of [
      'CREAR_ADMINISTRADO',
      'CREAR_ETIQUETA',
      'CREAR_LOTE',
      'CREAR_EXPEDIENTE',
      'DERIVAR_EXPEDIENTE',
      'RECIBIR_DERIVACION',
      'SUBIR_DOCUMENTO',
      'NUEVA_VERSION_DOCUMENTO',
      'DESCARGAR_DOCUMENTO',
      'ACTUALIZAR_ACCESO_DOCUMENTO',
    ]) {
      assert.ok(acciones.has(expected), `Debe existir evento de auditoría '${expected}'`);
    }

    const docsResp = await fetch(DOCS_JSON_URL);
    assert.equal(docsResp.status, 200);
    const openApi = (await docsResp.json()) as { paths: Record<string, unknown> };
    for (const expectedPath of [
      '/api/v1/administrados',
      '/api/v1/tipos-documento',
      '/api/v1/etiquetas',
      '/api/v1/lotes/resumen-campana',
      '/api/v1/expedientes/resumen-kpi',
      '/api/v1/expedientes/{id}/derivar',
      '/api/v1/derivaciones',
      '/api/v1/expedientes/{expedienteId}/documentos',
      '/api/v1/documentos/{id}/versiones',
      '/api/v1/documentos/{id}/url-segura',
    ]) {
      assert.ok(expectedPath in openApi.paths, `Swagger debe documentar '${expectedPath}'`);
    }

    console.log('\n✅ TODAS LAS 12 VALIDACIONES E2E DEL SPRINT 2 PASARON EXITOSAMENTE.');
  } finally {
    console.log('Limpiando objetos de prueba en MinIO y registros en PostgreSQL...');
    for (const key of uploadedMinioKeys) {
      await s3
        .send(new DeleteObjectCommand({ Bucket: MINIO_BUCKET, Key: key }))
        .catch(() => undefined);
    }

    await prisma.auditoriaEvento.deleteMany({
      where: { creadoEn: { gte: testStartTime } },
    });
    await prisma.sesionToken.deleteMany({
      where: { creadoEn: { gte: testStartTime } },
    });

    if (expedienteId) {
      await prisma.expediente.delete({ where: { id: expedienteId } }).catch(() => undefined);
    }
    if (loteId) {
      await prisma.loteDigitalizacion.delete({ where: { id: loteId } }).catch(() => undefined);
    }
    if (administradoId) {
      await prisma.administrado.delete({ where: { id: administradoId } }).catch(() => undefined);
    }
    if (etiquetaId) {
      await prisma.etiqueta.delete({ where: { id: etiquetaId } }).catch(() => undefined);
    }
    if (operadorGrtId) {
      await prisma.usuario.delete({ where: { id: operadorGrtId } }).catch(() => undefined);
    }

    await prisma.$disconnect();
    console.log('✔ Limpieza completa de MinIO y PostgreSQL finalizada.');
  }
}

run().catch((error: unknown) => {
  console.error('❌ Fallo en las pruebas E2E del Sprint 2:', error);
  process.exit(1);
});
