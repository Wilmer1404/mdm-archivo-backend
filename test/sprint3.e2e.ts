import 'dotenv/config';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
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
    'User-Agent': 'MDM-Sprint3-E2E/1.0',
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
      'User-Agent': 'MDM-Sprint3-E2E/1.0',
    },
    body: formData,
  });

  const body = (await response.json()) as ApiEnvelope<T>;
  return { status: response.status, body };
}

// -----------------------------------------------------------------------------
// Generadores de archivos reales en memoria (PDF WinAnsi, DOCX OOXML, PNG OCR)
// -----------------------------------------------------------------------------

function escapePdfString(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildValidSpanishPdf(text: string): Buffer {
  const streamContent = `BT\n/F1 12 Tf\n50 720 Td\n(${escapePdfString(text)}) Tj\nET\n`;
  const streamBuf = Buffer.from(streamContent, 'latin1');

  const objects: Buffer[] = [
    Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'),
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'latin1'),
    Buffer.from(
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n',
      'latin1',
    ),
    Buffer.concat([
      Buffer.from(`4 0 obj\n<< /Length ${streamBuf.length} >>\nstream\n`, 'latin1'),
      streamBuf,
      Buffer.from('endstream\nendobj\n', 'latin1'),
    ]),
    Buffer.from(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
      'latin1',
    ),
  ];

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets: number[] = [0];
  let currentOffset = chunks[0].length;

  for (const obj of objects) {
    offsets.push(currentOffset);
    chunks.push(obj);
    currentOffset += obj.length;
  }

  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'latin1'));

  return Buffer.concat(chunks);
}

function buildZipStore(entries: { name: string; content: Buffer }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf-8');
    const crc = crc32(entry.content) >>> 0;
    const size = entry.content.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, entry.content);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + size;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildValidDocx(paragraphText: string): Buffer {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r>
        <w:t>${paragraphText}</w:t>
      </w:r>
    </w:p>
  </w:body>
</w:document>`;

  return buildZipStore([
    { name: '[Content_Types].xml', content: Buffer.from(contentTypes, 'utf-8') },
    { name: '_rels/.rels', content: Buffer.from(rels, 'utf-8') },
    { name: 'word/document.xml', content: Buffer.from(documentXml, 'utf-8') },
  ]);
}

// Fuente bitmap 5x7 para renderizar PNG de alto contraste legible por Tesseract OCR
const GLYPHS_5X7: Record<string, readonly string[]> = {
  A: ['00100', '01010', '10001', '10001', '11111', '10001', '10001'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput) >>> 0, 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function buildReadableTextPng(text: string): Buffer {
  const scale = 8;
  const charW = 5;
  const charH = 7;
  const spacing = 2;
  const padX = 48;
  const padY = 48;

  const upper = text.toUpperCase();
  const width = padX * 2 + upper.length * (charW + spacing) * scale;
  const height = padY * 2 + charH * scale;

  // Grayscale 8-bit PNG (colorType 0): 0xFF blanco, 0x00 negro
  const stride = 1 + width;
  const raw = Buffer.alloc(stride * height, 0xff);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0; // filter byte = None
  }

  for (let idx = 0; idx < upper.length; idx += 1) {
    const glyph = GLYPHS_5X7[upper[idx]] ?? GLYPHS_5X7[' '];
    const originX = padX + idx * (charW + spacing) * scale;

    for (let gy = 0; gy < charH; gy += 1) {
      for (let gx = 0; gx < charW; gx += 1) {
        if (glyph[gy][gx] === '1') {
          for (let sy = 0; sy < scale; sy += 1) {
            for (let sx = 0; sx < scale; sx += 1) {
              const px = originX + gx * scale + sx;
              const py = padY + gy * scale + sy;
              raw[py * stride + 1 + px] = 0x00;
            }
          }
        }
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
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

async function waitForIndexed(
  documentoId: string,
  token: string,
  timeoutMs: number = 30000,
): Promise<{
  estadoIndexacion: string;
  textoExtraido: string;
  metodoExtraccion: string | null;
}> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const res = await apiJson<{
      estadoIndexacion: string;
      textoExtraido: string;
      metodoExtraccion: string | null;
    }>('GET', `/documentos/${documentoId}/texto-ocr`, { token });

    assert.equal(res.status, 200);
    if (res.body.data.estadoIndexacion === 'INDEXADO') {
      return res.body.data;
    }
    if (res.body.data.estadoIndexacion === 'ERROR') {
      throw new Error(`Documento ${documentoId} terminó con estadoIndexacion=ERROR`);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  throw new Error(`Timeout esperando indexación OCR del documento ${documentoId}`);
}

async function run(): Promise<void> {
  const prisma = new PrismaClient();
  const s3 = createS3Client();
  const testStartTime = new Date();

  let expedienteId: string | null = null;
  let operadorGrtId: string | null = null;
  const uploadedKeys: string[] = [];

  try {
    console.log('1. Autenticando como ADMIN y preparando expediente en GDU...');
    const adminLogin = await apiJson<{ accessToken: string }>('POST', '/auth/login', {
      body: {
        dni: ADMIN_DNI,
        password: ADMIN_PASSWORD,
        plataforma: 'WEB',
        dispositivoInfo: 'Sprint3 E2E',
      },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.body.data.accessToken;

    const deptosRes = await apiJson<{ id: number; sigla: string }[]>('GET', '/departamentos', {
      token: adminToken,
    });
    const gdu = deptosRes.body.data.find((d) => d.sigla === 'GDU');
    const grt = deptosRes.body.data.find((d) => d.sigla === 'GRT');
    assert.ok(gdu && grt);

    const rolesRes = await apiJson<{ id: number; codigo: string }[]>('GET', '/roles', {
      token: adminToken,
    });
    const operadorRole = rolesRes.body.data.find((r) => r.codigo === 'OPERADOR');
    assert.ok(operadorRole);

    const expRes = await apiJson<{ id: string; codigoExpediente: string }>(
      'POST',
      '/expedientes',
      {
        token: adminToken,
        body: {
          anio: 2026,
          asunto: 'Expediente Integral FTS y OCR Municipalidad de Marcona',
          departamentos: [{ departamentoId: gdu.id, tipoVinculo: 'PROPIETARIO', puedeEditar: true }],
        },
      },
    );
    assert.equal(expRes.status, 201);
    expedienteId = expRes.body.data.id;

    // -------------------------------------------------------------------------
    // 2. Extracción PDF Nativo (TIKA_NATIVO)
    // -------------------------------------------------------------------------
    console.log('2. Subiendo PDF nativo en español con tildes y esperando indexación BullMQ...');
    const pdfText =
      'Resolución de Alcaldía - Licencia de Funcionamiento Mercado Central de Marcona 2026';
    const pdfBuf = buildValidSpanishPdf(pdfText);
    const pdfForm = new FormData();
    pdfForm.append(
      'files',
      new Blob([new Uint8Array(pdfBuf)], { type: 'application/pdf' }),
      'resolucion-mercado-central.pdf',
    );
    pdfForm.append('titulo', 'Resolución de Alcaldía Mercado Central');

    const pdfUpload = await apiForm<{
      aceptados: { id: string; objetoKeyMinio: string; estadoIndexacion: string }[];
    }>('POST', `/expedientes/${expedienteId}/documentos`, pdfForm, adminToken);
    assert.equal(pdfUpload.status, 201);
    const pdfDoc = pdfUpload.body.data.aceptados[0];
    uploadedKeys.push(pdfDoc.objetoKeyMinio);

    const pdfOcr = await waitForIndexed(pdfDoc.id, adminToken);
    assert.equal(pdfOcr.estadoIndexacion, 'INDEXADO');
    assert.equal(pdfOcr.metodoExtraccion, 'TIKA_NATIVO');
    assert.ok(
      pdfOcr.textoExtraido.toLowerCase().includes('mercado central'),
      `Texto extraído del PDF debe contener 'mercado central', recibido: "${pdfOcr.textoExtraido}"`,
    );

    // -------------------------------------------------------------------------
    // 3. Extracción Word OOXML (.docx -> TIKA_NATIVO)
    // -------------------------------------------------------------------------
    console.log('3. Subiendo Word OOXML (.docx) real y verificando indexación...');
    const docxUniqueToken = 'HIDROMARCONA99';
    const docxBuf = buildValidDocx(
      `Memoria Descriptiva de Saneamiento Hidraulico Bahia San Juan de Marcona - Codigo ${docxUniqueToken}`,
    );
    const docxForm = new FormData();
    docxForm.append(
      'files',
      new Blob([new Uint8Array(docxBuf)], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      'memoria-saneamiento.docx',
    );
    docxForm.append('titulo', 'Memoria Descriptiva de Saneamiento');

    const docxUpload = await apiForm<{
      aceptados: { id: string; objetoKeyMinio: string }[];
    }>('POST', `/expedientes/${expedienteId}/documentos`, docxForm, adminToken);
    assert.equal(docxUpload.status, 201);
    const docxDoc = docxUpload.body.data.aceptados[0];
    uploadedKeys.push(docxDoc.objetoKeyMinio);

    const docxOcr = await waitForIndexed(docxDoc.id, adminToken);
    assert.equal(docxOcr.estadoIndexacion, 'INDEXADO');
    assert.equal(docxOcr.metodoExtraccion, 'TIKA_NATIVO');
    assert.ok(
      docxOcr.textoExtraido.includes(docxUniqueToken),
      `Texto extraído del DOCX debe contener ${docxUniqueToken}, recibido: "${docxOcr.textoExtraido}"`,
    );

    // -------------------------------------------------------------------------
    // 4. Extracción Imagen OCR (PNG -> TESSERACT_OCR real en mdm_tika)
    // -------------------------------------------------------------------------
    console.log('4. Subiendo imagen PNG con texto nítido y verificando Tesseract OCR real...');
    const pngBuf = buildReadableTextPng('ACTA MARCONA 2026');
    const pngForm = new FormData();
    pngForm.append(
      'files',
      new Blob([new Uint8Array(pngBuf)], { type: 'image/png' }),
      'acta-escaneada.png',
    );
    pngForm.append('titulo', 'Acta Escaneada de Sesion');

    const pngUpload = await apiForm<{
      aceptados: { id: string; objetoKeyMinio: string }[];
    }>('POST', `/expedientes/${expedienteId}/documentos`, pngForm, adminToken);
    assert.equal(pngUpload.status, 201);
    const pngDoc = pngUpload.body.data.aceptados[0];
    uploadedKeys.push(pngDoc.objetoKeyMinio);

    const pngOcr = await waitForIndexed(pngDoc.id, adminToken, 45000);
    assert.equal(pngOcr.estadoIndexacion, 'INDEXADO');
    assert.equal(pngOcr.metodoExtraccion, 'TESSERACT_OCR');
    assert.ok(
      /marcona|acta|2026/i.test(pngOcr.textoExtraido),
      `Tesseract debe extraer texto legible de la imagen PNG, recibido: "${pngOcr.textoExtraido}"`,
    );
    console.log(`   ✔ Tesseract OCR extrajo: "${pngOcr.textoExtraido}"`);

    // -------------------------------------------------------------------------
    // 5. Búsqueda Full-Text Real (GET /api/v1/busqueda)
    // -------------------------------------------------------------------------
    console.log('5. Verificando búsqueda FTS en español (sin tildes + plurales + <mark> + facets)...');
    const searchPdf = await apiJson<{
      items: {
        documentoId: string;
        fragmento: string;
        relevancia: number;
        porcentajeCoincidencia: number;
        departamentos: { sigla: string }[];
      }[];
      pagination: { total: number };
      elapsedMs: number;
      facets: {
        porAnio: { anio: number; total: number }[];
        porExtension: { extension: string; total: number }[];
        porDepartamento: { sigla: string; total: number }[];
      };
    }>('GET', '/busqueda?q=resolucion%20licencias%20mercado', { token: adminToken });

    assert.equal(searchPdf.status, 200);
    const matchedPdf = searchPdf.body.data.items.find((item) => item.documentoId === pdfDoc.id);
    assert.ok(matchedPdf, 'Búsqueda FTS debe encontrar el PDF con consulta sin tildes y plural');
    assert.ok(
      matchedPdf.fragmento.includes('<mark>') && matchedPdf.fragmento.includes('</mark>'),
      `El fragmento debe incluir resaltado <mark>...</mark>, recibido: "${matchedPdf.fragmento}"`,
    );
    assert.ok(matchedPdf.relevancia > 0);
    assert.ok(searchPdf.body.data.elapsedMs >= 0);
    assert.ok(searchPdf.body.data.facets.porExtension.some((f) => f.extension === 'pdf'));
    assert.ok(searchPdf.body.data.facets.porDepartamento.some((f) => f.sigla === 'GDU'));
    console.log(
      `   ✔ Búsqueda FTS resuelta en ${searchPdf.body.data.elapsedMs} ms | Fragmento: ${matchedPdf.fragmento}`,
    );

    console.log('6. Verificando búsqueda filtrada por extensiones=docx...');
    const searchDocx = await apiJson<{
      items: { documentoId: string; extension: string }[];
      pagination: { total: number };
    }>('GET', `/busqueda?q=${docxUniqueToken}&extensiones=docx`, { token: adminToken });
    assert.equal(searchDocx.status, 200);
    assert.equal(searchDocx.body.data.items.length, 1);
    assert.equal(searchDocx.body.data.items[0].documentoId, docxDoc.id);
    assert.equal(searchDocx.body.data.items[0].extension, 'docx');

    // -------------------------------------------------------------------------
    // 7. Anti-IDOR estricto en Búsqueda (expediente y documento_departamento)
    // -------------------------------------------------------------------------
    console.log('7. Verificando Anti-IDOR estricto en GET /api/v1/busqueda...');
    const opRes = await apiJson<{ id: string }>('POST', '/usuarios', {
      token: adminToken,
      body: {
        dni: '99887766',
        nombres: 'Jorge Luis',
        apellidos: 'Huaman Torres',
        correo: 'operador.grt.s3@munimarcona.gob.pe',
        password: 'OperadorS3_2026!',
        rolId: operadorRole.id,
        departamentos: [{ departamentoId: grt.id, esJefeArea: false }],
      },
    });
    assert.equal(opRes.status, 201);
    operadorGrtId = opRes.body.data.id;

    const opLogin = await apiJson<{ accessToken: string }>('POST', '/auth/login', {
      body: {
        dni: '99887766',
        password: 'OperadorS3_2026!',
        plataforma: 'WEB',
      },
    });
    assert.equal(opLogin.status, 200);
    const grtToken = opLogin.body.data.accessToken;

    const grtSearchBefore = await apiJson<{
      items: unknown[];
      pagination: { total: number };
      facets: { porAnio: unknown[]; porExtension: unknown[]; porDepartamento: unknown[] };
    }>('GET', '/busqueda?q=resolucion%20licencias%20mercado', { token: grtToken });
    assert.equal(grtSearchBefore.status, 200);
    assert.equal(grtSearchBefore.body.data.items.length, 0, 'GRT debe recibir 0 resultados');
    assert.equal(grtSearchBefore.body.data.pagination.total, 0);
    assert.equal(
      grtSearchBefore.body.data.facets.porDepartamento.length,
      0,
      'Facets tampoco deben filtrar datos de áreas no autorizadas',
    );

    // Dar acceso al expediente a GRT, verificar que aparece, y luego restringir el PDF solo a GDU
    const grantExp = await apiJson('POST', `/expedientes/${expedienteId}/departamentos`, {
      token: adminToken,
      body: { departamentoId: grt.id, tipoVinculo: 'CONSULTA', puedeEditar: false },
    });
    assert.equal(grantExp.status, 201);

    const grtSearchGranted = await apiJson<{ items: { documentoId: string }[] }>(
      'GET',
      '/busqueda?q=resolucion%20licencias%20mercado',
      { token: grtToken },
    );
    assert.equal(grtSearchGranted.status, 200);
    assert.ok(
      grtSearchGranted.body.data.items.some((i) => i.documentoId === pdfDoc.id),
      'Al conceder acceso al expediente, GRT ya encuentra el PDF',
    );

    const restrictPdf = await apiJson('PUT', `/documentos/${pdfDoc.id}/departamentos`, {
      token: adminToken,
      body: { departamentos: [{ departamentoId: gdu.id, nivelAcceso: 'EDICION' }] },
    });
    assert.equal(restrictPdf.status, 200);

    const grtSearchRestricted = await apiJson<{ items: { documentoId: string }[] }>(
      'GET',
      '/busqueda?q=resolucion%20licencias%20mercado',
      { token: grtToken },
    );
    assert.equal(grtSearchRestricted.status, 200);
    assert.equal(
      grtSearchRestricted.body.data.items.some((i) => i.documentoId === pdfDoc.id),
      false,
      'Al restringir el PDF en documento_departamento solo a GDU, desaparece de la búsqueda de GRT',
    );

    // -------------------------------------------------------------------------
    // 8. Monitor OCR y Reprocesamiento manual
    // -------------------------------------------------------------------------
    console.log('8. Verificando monitor OCR (/ocr/resumen, /ocr/cola y /ocr/reprocesar)...');
    const ocrResumen = await apiJson<{
      salud: { redis: { up: boolean }; tika: { up: boolean; version: string | null } };
      colaBullmq: { workerActive: boolean };
      documentosPorEstado: { INDEXADO: number };
      rendimiento: { totalCompletados: number; duracionPromedioMs: number };
    }>('GET', '/ocr/resumen', { token: adminToken });

    assert.equal(ocrResumen.status, 200);
    assert.equal(ocrResumen.body.data.salud.redis.up, true, 'Redis debe estar saludable');
    assert.equal(ocrResumen.body.data.salud.tika.up, true, 'Tika debe estar saludable');
    assert.equal(ocrResumen.body.data.colaBullmq.workerActive, true, 'Worker BullMQ debe estar activo');
    assert.ok(ocrResumen.body.data.documentosPorEstado.INDEXADO >= 3);
    assert.ok(ocrResumen.body.data.rendimiento.totalCompletados >= 3);

    const ocrCola = await apiJson<{
      items: { id: string; estado: string; duracionMs: number | null }[];
    }>('GET', `/ocr/cola?expedienteId=${expedienteId}`, { token: adminToken });
    assert.equal(ocrCola.status, 200);
    assert.ok(ocrCola.body.data.items.length >= 3);
    assert.ok(
      ocrCola.body.data.items.every((job) => job.duracionMs !== null && job.duracionMs >= 0),
      'Todos los trabajos completados deben registrar duracionMs',
    );

    const reprocessRes = await apiJson<{ documentoId: string; estado: string }>(
      'POST',
      `/ocr/reprocesar/${pdfDoc.id}`,
      { token: adminToken },
    );
    assert.equal(reprocessRes.status, 202);
    assert.equal(reprocessRes.body.data.estado, 'EN_COLA');

    const reindexed = await waitForIndexed(pdfDoc.id, adminToken);
    assert.equal(reindexed.estadoIndexacion, 'INDEXADO');

    // Verificar Swagger OpenAPI incluye todos los endpoints del Sprint 3
    const docsResp = await fetch(DOCS_JSON_URL);
    assert.equal(docsResp.status, 200);
    const openApi = (await docsResp.json()) as { paths: Record<string, unknown> };
    for (const expectedPath of [
      '/api/v1/documentos/{id}/texto-ocr',
      '/api/v1/ocr/resumen',
      '/api/v1/ocr/cola',
      '/api/v1/ocr/reprocesar/{documentoId}',
      '/api/v1/ocr/reprocesar-fallidos',
      '/api/v1/busqueda',
    ]) {
      assert.ok(expectedPath in openApi.paths, `Swagger debe documentar '${expectedPath}'`);
    }

    console.log('\n✅ TODAS LAS VALIDACIONES E2E DEL SPRINT 3 (PDF + DOCX + TESSERACT OCR + FTS + ANTI-IDOR + MONITOR) PASARON EXITOSAMENTE.');
  } finally {
    console.log('Limpiando objetos de prueba en MinIO y registros en PostgreSQL...');
    for (const key of uploadedKeys) {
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
    if (operadorGrtId) {
      await prisma.usuario.delete({ where: { id: operadorGrtId } }).catch(() => undefined);
    }

    await prisma.$disconnect();
    console.log('✔ Limpieza completa de MinIO y PostgreSQL finalizada.');
  }
}

run().catch((error: unknown) => {
  console.error('❌ Fallo en las pruebas E2E del Sprint 3:', error);
  process.exit(1);
});
