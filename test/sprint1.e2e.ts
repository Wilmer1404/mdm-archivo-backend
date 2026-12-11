import 'dotenv/config';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000/api/v1';
const DOCS_JSON_URL = process.env.E2E_DOCS_URL ?? 'http://localhost:3000/api/docs-json';
const ADMIN_DNI = '00000001';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'AdminMarcona2026!';

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  timestamp: string;
  statusCode?: number;
  message?: string | string[];
}

interface RequestResult<T = unknown> {
  status: number;
  body: ApiEnvelope<T>;
}

async function apiRequest<T = unknown>(
  method: string,
  path: string,
  options?: { token?: string; body?: unknown },
): Promise<RequestResult<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'MDM-Sprint1-E2E/1.0',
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

interface LoginData {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  usuario: {
    id: string;
    dni: string;
    correo: string;
    rol: { id: number; codigo: string; nombre: string };
    permisos: string[];
    departamentos: { id: number; sigla: string; nombre: string; esJefeArea: boolean }[];
    passwordHash?: string;
  };
}

interface RoleItem {
  id: number;
  codigo: string;
  permisos: { id: number; codigo: string }[];
  totalUsuarios: number;
}

interface DepartamentoNodo {
  id: number;
  sigla: string;
  nombre: string;
  _count: { usuarios: number; expedientes: number };
  hijos: DepartamentoNodo[];
}

interface AuditoriaPaginated {
  items: {
    id: string;
    accion: string;
    entidadTipo: string;
    creadoEn: string;
  }[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

async function run(): Promise<void> {
  const prisma = new PrismaClient();
  const testStartTime = new Date();
  let testDeptId: number | null = null;
  let testConsultorId: string | null = null;

  try {
    console.log('1. Verificando GET /api/v1/health (público)...');
    const healthRes = await apiRequest<{ status: string; database: { status: string } }>(
      'GET',
      '/health',
    );
    assert.equal(healthRes.status, 200, 'Health debe responder 200 OK');
    assert.equal(healthRes.body.success, true);
    assert.equal(healthRes.body.data.database.status, 'up');

    console.log('2. Verificando GET /api/v1/usuarios sin token -> 401...');
    const unauthRes = await apiRequest('GET', '/usuarios');
    assert.equal(unauthRes.status, 401, 'Sin Bearer token debe responder 401 Unauthorized');

    console.log('3. Verificando login fallido -> 401...');
    const badLoginRes = await apiRequest('POST', '/auth/login', {
      body: {
        dni: ADMIN_DNI,
        password: 'PasswordIncorrecta123!',
        plataforma: 'WEB',
      },
    });
    assert.equal(badLoginRes.status, 401, 'Credenciales inválidas debe responder 401');

    console.log('4. Verificando login con admin del seed (00000001)...');
    const loginRes = await apiRequest<LoginData>('POST', '/auth/login', {
      body: {
        dni: ADMIN_DNI,
        password: ADMIN_PASSWORD,
        plataforma: 'WEB',
        dispositivoInfo: 'Sprint1 E2E Runner',
      },
    });
    assert.equal(loginRes.status, 200, 'Login admin debe responder 200 OK');
    assert.ok(loginRes.body.data.accessToken, 'Debe retornar accessToken');
    assert.ok(loginRes.body.data.refreshToken, 'Debe retornar refreshToken');
    assert.equal(
      'passwordHash' in loginRes.body.data.usuario,
      false,
      'Nunca debe exponer passwordHash',
    );
    const adminId = loginRes.body.data.usuario.id;
    const oldRefreshToken = loginRes.body.data.refreshToken;
    let adminAccessToken = loginRes.body.data.accessToken;

    console.log('5. Verificando GET /api/v1/auth/me...');
    const meRes = await apiRequest<LoginData['usuario']>('GET', '/auth/me', {
      token: adminAccessToken,
    });
    assert.equal(meRes.status, 200, '/auth/me debe responder 200 OK');
    assert.equal(meRes.body.data.rol.codigo, 'ADMIN');
    assert.equal(meRes.body.data.permisos.length, 25, 'ADMIN debe tener 25 permisos');
    const deptSiglas = meRes.body.data.departamentos.map((d) => d.sigla).sort();
    assert.deepEqual(deptSiglas, ['ARC', 'OTI'], 'Admin debe estar vinculado a OTI y ARC');
    assert.equal('passwordHash' in meRes.body.data, false);

    console.log('6. Verificando GET /api/v1/auth/sesiones...');
    const sesionesRes = await apiRequest<{ id: string; refreshTokenHash?: string }[]>(
      'GET',
      '/auth/sesiones',
      { token: adminAccessToken },
    );
    assert.equal(sesionesRes.status, 200);
    assert.ok(sesionesRes.body.data.length >= 1);
    assert.equal(
      'refreshTokenHash' in sesionesRes.body.data[0],
      false,
      'Nunca debe exponer refreshTokenHash',
    );

    console.log('7. Verificando rotación de refresh token y detección de reuso...');
    const refreshRes = await apiRequest<LoginData>('POST', '/auth/refresh', {
      body: { refreshToken: oldRefreshToken },
    });
    assert.equal(refreshRes.status, 200, 'Rotación válida debe responder 200 OK');
    const rotatedRefreshToken = refreshRes.body.data.refreshToken;
    assert.notEqual(rotatedRefreshToken, oldRefreshToken, 'Refresh token debe rotar');

    // Reusar el refresh token antiguo -> debe devolver 401 y revocar TODAS las sesiones
    const reuseRes = await apiRequest('POST', '/auth/refresh', {
      body: { refreshToken: oldRefreshToken },
    });
    assert.equal(reuseRes.status, 401, 'Reuso de refresh token antiguo debe responder 401');

    // Comprobar que el token rotado también quedó revocado tras la alerta de reuso
    const afterReuseRes = await apiRequest('POST', '/auth/refresh', {
      body: { refreshToken: rotatedRefreshToken },
    });
    assert.equal(
      afterReuseRes.status,
      401,
      'Tras detectar reuso, todas las sesiones activas deben quedar revocadas',
    );

    // Nuevo login limpio de admin para continuar pruebas
    const reLoginRes = await apiRequest<LoginData>('POST', '/auth/login', {
      body: {
        dni: ADMIN_DNI,
        password: ADMIN_PASSWORD,
        plataforma: 'WEB',
      },
    });
    assert.equal(reLoginRes.status, 200);
    adminAccessToken = reLoginRes.body.data.accessToken;
    const adminRefreshToken = reLoginRes.body.data.refreshToken;

    console.log('8. Verificando GET /api/v1/roles, /api/v1/permisos y protección de ADMIN...');
    const rolesRes = await apiRequest<RoleItem[]>('GET', '/roles', { token: adminAccessToken });
    assert.equal(rolesRes.status, 200);
    assert.equal(rolesRes.body.data.length, 5, 'Deben existir 5 roles activos');
    for (const rol of rolesRes.body.data) {
      assert.ok(rol.permisos.length > 0, `El rol ${rol.codigo} debe tener permisos asignados`);
    }
    const adminRole = rolesRes.body.data.find((r) => r.codigo === 'ADMIN');
    const consultorRole = rolesRes.body.data.find((r) => r.codigo === 'CONSULTOR');
    assert.ok(adminRole && consultorRole);

    const permisosRes = await apiRequest<{ id: number; codigo: string }[]>('GET', '/permisos', {
      token: adminAccessToken,
    });
    assert.equal(permisosRes.status, 200);
    assert.equal(permisosRes.body.data.length, 25);

    const badAdminPermsRes = await apiRequest('PUT', `/roles/${adminRole.id}/permisos`, {
      token: adminAccessToken,
      body: { permisoIds: [] },
    });
    assert.equal(
      badAdminPermsRes.status,
      400,
      'No se debe permitir vaciar permisos esenciales del rol ADMIN',
    );

    console.log('9. Verificando GET /api/v1/departamentos/arbol y prevención de ciclos...');
    const arbolRes = await apiRequest<DepartamentoNodo[]>('GET', '/departamentos/arbol', {
      token: adminAccessToken,
    });
    assert.equal(arbolRes.status, 200);
    const alcNode = arbolRes.body.data.find((n) => n.sigla === 'ALC');
    assert.ok(alcNode, 'ALC debe ser nodo raíz del árbol');
    const gmNode = alcNode.hijos.find((n) => n.sigla === 'GM');
    assert.ok(gmNode, 'GM debe ser hijo directo de ALC');
    assert.ok(gmNode.hijos.length >= 7, 'GM debe tener al menos las 7 áreas sembradas');
    const otiNode = gmNode.hijos.find((n) => n.sigla === 'OTI');
    const arcNode = gmNode.hijos.find((n) => n.sigla === 'ARC');
    const gduNode = gmNode.hijos.find((n) => n.sigla === 'GDU');
    assert.ok(otiNode && arcNode && gduNode);

    // Intento de ciclo jerárquico (poner a ALC como hijo de su nieto OTI)
    const cycleRes = await apiRequest('PATCH', `/departamentos/${alcNode.id}`, {
      token: adminAccessToken,
      body: { padreId: otiNode.id },
    });
    assert.equal(cycleRes.status, 400, 'Ciclo jerárquico debe devolver 400 Bad Request');

    // Intento de auto-padre
    const selfCycleRes = await apiRequest('PATCH', `/departamentos/${gduNode.id}`, {
      token: adminAccessToken,
      body: { padreId: gduNode.id },
    });
    assert.equal(selfCycleRes.status, 400, 'Auto-padre debe devolver 400 Bad Request');

    // Intento de desactivar GM teniendo hijos activos -> 409 Conflict
    const conflictDeleteDeptRes = await apiRequest('DELETE', `/departamentos/${gmNode.id}`, {
      token: adminAccessToken,
    });
    assert.equal(conflictDeleteDeptRes.status, 409, 'Desactivar nodo con hijos activos -> 409');

    // Crear y desactivar un subdepartamento de prueba
    const createDeptRes = await apiRequest<{ id: number; sigla: string }>(
      'POST',
      '/departamentos',
      {
        token: adminAccessToken,
        body: {
          sigla: 'sgop_e2e',
          nombre: 'Subgerencia de Pruebas E2E',
          padreId: gduNode.id,
          descripcion: 'Departamento temporal de verificación Sprint 1',
        },
      },
    );
    assert.equal(createDeptRes.status, 201);
    assert.equal(createDeptRes.body.data.sigla, 'SGOP_E2E', 'La sigla debe normalizarse a mayúsculas');
    testDeptId = createDeptRes.body.data.id;

    const deleteDeptRes = await apiRequest<{ activo: boolean }>(
      'DELETE',
      `/departamentos/${testDeptId}`,
      { token: adminAccessToken },
    );
    assert.equal(deleteDeptRes.status, 200);
    assert.equal(deleteDeptRes.body.data.activo, false);

    console.log('10. Verificando CRUD de usuarios + RBAC real con rol CONSULTOR...');
    const createConsultorRes = await apiRequest<{
      id: string;
      dni: string;
      departamentos: { id: number; sigla: string; esJefeArea: boolean }[];
      passwordHash?: string;
    }>('POST', '/usuarios', {
      token: adminAccessToken,
      body: {
        dni: '77889900',
        nombres: 'Lucía Fernanda',
        apellidos: 'Rojas Valdivia',
        correo: 'consultor.e2e@munimarcona.gob.pe',
        password: 'ConsultorMarcona2026!',
        rolId: consultorRole.id,
        cargo: 'Consultora Externa E2E',
        departamentos: [
          { departamentoId: otiNode.id, esJefeArea: false },
          { departamentoId: arcNode.id, esJefeArea: false },
        ],
      },
    });
    assert.equal(createConsultorRes.status, 201, 'Creación de usuario CONSULTOR debe responder 201');
    assert.equal(createConsultorRes.body.data.departamentos.length, 2);
    assert.equal('passwordHash' in createConsultorRes.body.data, false);
    testConsultorId = createConsultorRes.body.data.id;

    // Login con CONSULTOR
    const consultorLoginRes = await apiRequest<LoginData>('POST', '/auth/login', {
      body: {
        dni: '77889900',
        password: 'ConsultorMarcona2026!',
        plataforma: 'ANDROID',
        dispositivoInfo: 'Pixel E2E',
      },
    });
    assert.equal(consultorLoginRes.status, 200, 'Login de CONSULTOR debe responder 200');
    const consultorToken = consultorLoginRes.body.data.accessToken;

    // CONSULTOR intenta crear usuario -> debe devolver 403 Forbidden
    const forbiddenCreateUserRes = await apiRequest('POST', '/usuarios', {
      token: consultorToken,
      body: {
        dni: '77889901',
        nombres: 'Intento',
        apellidos: 'No Autorizado',
        correo: 'noautorizado@munimarcona.gob.pe',
        password: 'Password2026!',
        rolId: consultorRole.id,
        departamentos: [{ departamentoId: otiNode.id, esJefeArea: false }],
      },
    });
    assert.equal(
      forbiddenCreateUserRes.status,
      403,
      'CONSULTOR intentando crear usuario debe devolver 403 Forbidden',
    );

    // CONSULTOR sí puede consultar el árbol de departamentos (tiene departamentos.ver)
    const consultorArbolRes = await apiRequest('GET', '/departamentos/arbol', {
      token: consultorToken,
    });
    assert.equal(consultorArbolRes.status, 200, 'CONSULTOR debe poder leer /departamentos/arbol');

    // Detalle de usuario + revocación remota + auto-eliminación bloqueada + borrado lógico
    const detailUserRes = await apiRequest<{ sesionesActivasCount: number; passwordHash?: string }>(
      'GET',
      `/usuarios/${testConsultorId}`,
      { token: adminAccessToken },
    );
    assert.equal(detailUserRes.status, 200);
    assert.ok(detailUserRes.body.data.sesionesActivasCount >= 1);
    assert.equal('passwordHash' in detailUserRes.body.data, false);

    const revokeRemoteRes = await apiRequest<{ sesionesRevocadas: number }>(
      'POST',
      `/usuarios/${testConsultorId}/revocar-sesiones`,
      { token: adminAccessToken },
    );
    assert.equal(revokeRemoteRes.status, 200);
    assert.ok(revokeRemoteRes.body.data.sesionesRevocadas >= 1);

    const selfDeleteRes = await apiRequest('DELETE', `/usuarios/${adminId}`, {
      token: adminAccessToken,
    });
    assert.equal(selfDeleteRes.status, 400, 'Auto-eliminación debe devolver 400 Bad Request');

    const softDeleteRes = await apiRequest<{ eliminado: boolean }>(
      'DELETE',
      `/usuarios/${testConsultorId}`,
      { token: adminAccessToken },
    );
    assert.equal(softDeleteRes.status, 200);
    assert.equal(softDeleteRes.body.data.eliminado, true);

    // Logout limpio del admin
    const logoutRes = await apiRequest<{ sesionRevocada: boolean }>('POST', '/auth/logout', {
      token: adminAccessToken,
      body: { refreshToken: adminRefreshToken },
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.data.sesionRevocada, true);

    console.log('11. Verificando GET /api/v1/auditoria (BigInt serializado a string)...');
    const auditRes = await apiRequest<AuditoriaPaginated>('GET', '/auditoria?limit=50', {
      token: adminAccessToken,
    });
    assert.equal(auditRes.status, 200, 'GET /auditoria debe responder 200 OK');
    assert.ok(auditRes.body.data.items.length > 0, 'Debe contener eventos de auditoría');
    const acciones = new Set(auditRes.body.data.items.map((e) => e.accion));
    for (const item of auditRes.body.data.items) {
      assert.equal(typeof item.id, 'string', 'auditoria_eventos.id (BigInt) debe serializarse a string');
    }
    for (const expectedAction of [
      'LOGIN',
      'LOGIN_FALLIDO',
      'REFRESH_TOKEN_REUSO',
      'CREAR_DEPARTAMENTO',
      'DESACTIVAR_DEPARTAMENTO',
      'CREAR_USUARIO',
      'REVOCAR_SESIONES_USUARIO',
      'ELIMINAR_USUARIO',
      'LOGOUT',
    ]) {
      assert.ok(
        acciones.has(expectedAction),
        `La auditoría debe registrar la acción '${expectedAction}'`,
      );
    }

    console.log('12. Verificando especificación Swagger /api/docs-json...');
    const docsResponse = await fetch(DOCS_JSON_URL);
    assert.equal(docsResponse.status, 200);
    const openApi = (await docsResponse.json()) as { paths: Record<string, unknown> };
    for (const expectedPath of [
      '/api/v1/health',
      '/api/v1/auth/login',
      '/api/v1/auth/refresh',
      '/api/v1/auth/me',
      '/api/v1/roles',
      '/api/v1/permisos',
      '/api/v1/departamentos/arbol',
      '/api/v1/usuarios',
      '/api/v1/auditoria',
    ]) {
      assert.ok(
        expectedPath in openApi.paths,
        `Swagger debe documentar el endpoint '${expectedPath}'`,
      );
    }

    console.log('\n✅ TODAS LAS 12 VALIDACIONES E2E DEL SPRINT 1 PASARON EXITOSAMENTE.');
  } finally {
    console.log('Limpiando registros temporales de prueba...');
    await prisma.auditoriaEvento.deleteMany({
      where: {
        creadoEn: { gte: testStartTime },
      },
    });
    await prisma.sesionToken.deleteMany({
      where: {
        creadoEn: { gte: testStartTime },
      },
    });
    if (testConsultorId) {
      await prisma.usuario.delete({ where: { id: testConsultorId } }).catch(() => undefined);
    }
    if (testDeptId) {
      await prisma.departamento.delete({ where: { id: testDeptId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
    console.log('✔ Limpieza completada.');
  }
}

run().catch((error: unknown) => {
  console.error('❌ Fallo en las pruebas E2E del Sprint 1:', error);
  process.exit(1);
});
