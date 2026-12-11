import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

interface RoleSeed {
  codigo: string;
  nombre: string;
  descripcion: string;
}

interface PermisoSeed {
  codigo: string;
  modulo: string;
  descripcion: string;
}

interface TipoDocumentoSeed {
  codigo: string;
  nombre: string;
  requiereOcr: boolean;
}

interface DepartamentoHijoSeed {
  sigla: string;
  nombre: string;
  descripcion: string;
}

const ROLES: readonly RoleSeed[] = [
  {
    codigo: 'ADMIN',
    nombre: 'Administrador del Sistema',
    descripcion: 'Control total sobre seguridad, estructura orgánica, expedientes, OCR y auditoría.',
  },
  {
    codigo: 'ARCHIVO_CENTRAL',
    nombre: 'Archivo Central',
    descripcion: 'Gestión de archivo histórico, lotes de digitalización, verificación y custodia documental.',
  },
  {
    codigo: 'JEFE_AREA',
    nombre: 'Jefe de Área',
    descripcion: 'Supervisión, aprobación y derivación de expedientes dentro de su gerencia o unidad.',
  },
  {
    codigo: 'OPERADOR',
    nombre: 'Operador Documental',
    descripcion: 'Registro de expedientes, carga de documentos y digitalización operativa.',
  },
  {
    codigo: 'CONSULTOR',
    nombre: 'Consultor',
    descripcion: 'Acceso de solo lectura y búsqueda sobre expedientes y documentos autorizados.',
  },
];

const PERMISOS: readonly PermisoSeed[] = [
  // Expedientes
  { codigo: 'expedientes.ver', modulo: 'expedientes', descripcion: 'Consultar expedientes asignados o visibles' },
  { codigo: 'expedientes.crear', modulo: 'expedientes', descripcion: 'Registrar nuevos expedientes' },
  { codigo: 'expedientes.editar', modulo: 'expedientes', descripcion: 'Modificar metadatos y estado de expedientes' },
  { codigo: 'expedientes.eliminar', modulo: 'expedientes', descripcion: 'Anular o eliminar lógicamente expedientes' },

  // Documentos
  { codigo: 'documentos.ver', modulo: 'documentos', descripcion: 'Visualizar metadatos y vista previa de documentos' },
  { codigo: 'documentos.subir', modulo: 'documentos', descripcion: 'Cargar documentos y nuevas versiones al repositorio' },
  { codigo: 'documentos.descargar', modulo: 'documentos', descripcion: 'Descargar archivos originales desde MinIO' },
  { codigo: 'documentos.editar', modulo: 'documentos', descripcion: 'Actualizar metadatos de documentos' },
  { codigo: 'documentos.eliminar', modulo: 'documentos', descripcion: 'Eliminar lógicamente documentos' },

  // Derivaciones
  { codigo: 'derivaciones.ver', modulo: 'derivaciones', descripcion: 'Consultar historial de derivaciones' },
  { codigo: 'derivaciones.enviar', modulo: 'derivaciones', descripcion: 'Derivar expedientes a otros departamentos' },
  { codigo: 'derivaciones.recibir', modulo: 'derivaciones', descripcion: 'Recepcionar o rechazar expedientes derivados' },

  // Lotes de digitalización
  { codigo: 'lotes.ver', modulo: 'lotes', descripcion: 'Consultar lotes de digitalización histórica' },
  { codigo: 'lotes.crear', modulo: 'lotes', descripcion: 'Crear lotes de digitalización' },
  { codigo: 'lotes.editar', modulo: 'lotes', descripcion: 'Actualizar y cerrar lotes de digitalización' },
  { codigo: 'lotes.verificar', modulo: 'lotes', descripcion: 'Verificar control de calidad de lotes' },

  // Usuarios
  { codigo: 'usuarios.ver', modulo: 'usuarios', descripcion: 'Listar y consultar usuarios' },
  { codigo: 'usuarios.crear', modulo: 'usuarios', descripcion: 'Crear nuevos usuarios del sistema' },
  { codigo: 'usuarios.editar', modulo: 'usuarios', descripcion: 'Editar usuarios, roles y áreas asignadas' },
  { codigo: 'usuarios.desactivar', modulo: 'usuarios', descripcion: 'Activar o desactivar cuentas de usuario' },

  // Departamentos
  { codigo: 'departamentos.ver', modulo: 'departamentos', descripcion: 'Consultar estructura orgánica municipal' },
  { codigo: 'departamentos.crear', modulo: 'departamentos', descripcion: 'Crear nuevas gerencias o subgerencias' },
  { codigo: 'departamentos.editar', modulo: 'departamentos', descripcion: 'Actualizar estructura orgánica municipal' },

  // Auditoría y OCR
  { codigo: 'auditoria.ver', modulo: 'auditoria', descripcion: 'Consultar bitácora de eventos de auditoría' },
  { codigo: 'ocr.reprocesar', modulo: 'ocr', descripcion: 'Reencolar documentos para extracción Tika/OCR' },
];

const PERMISOS_POR_ROL: Record<string, readonly string[]> = {
  ADMIN: PERMISOS.map((permiso) => permiso.codigo),
  ARCHIVO_CENTRAL: [
    'expedientes.ver',
    'expedientes.crear',
    'expedientes.editar',
    'documentos.ver',
    'documentos.subir',
    'documentos.descargar',
    'documentos.editar',
    'derivaciones.ver',
    'derivaciones.enviar',
    'derivaciones.recibir',
    'lotes.ver',
    'lotes.crear',
    'lotes.editar',
    'lotes.verificar',
    'departamentos.ver',
    'ocr.reprocesar',
  ],
  JEFE_AREA: [
    'expedientes.ver',
    'expedientes.crear',
    'expedientes.editar',
    'documentos.ver',
    'documentos.subir',
    'documentos.descargar',
    'documentos.editar',
    'derivaciones.ver',
    'derivaciones.enviar',
    'derivaciones.recibir',
    'lotes.ver',
    'usuarios.ver',
    'departamentos.ver',
  ],
  OPERADOR: [
    'expedientes.ver',
    'expedientes.crear',
    'expedientes.editar',
    'documentos.ver',
    'documentos.subir',
    'documentos.descargar',
    'derivaciones.ver',
    'derivaciones.enviar',
    'derivaciones.recibir',
    'lotes.ver',
    'lotes.crear',
    'lotes.editar',
    'departamentos.ver',
  ],
  CONSULTOR: [
    'expedientes.ver',
    'documentos.ver',
    'documentos.descargar',
    'derivaciones.ver',
    'departamentos.ver',
  ],
};

const DEPARTAMENTOS_HIJOS_GM: readonly DepartamentoHijoSeed[] = [
  {
    sigla: 'OGA',
    nombre: 'Gerencia de Administración y Finanzas',
    descripcion: 'Órgano de apoyo encargado de la administración de recursos financieros, logísticos y humanos.',
  },
  {
    sigla: 'GDU',
    nombre: 'Gerencia de Desarrollo Urbano y Obras Públicas',
    descripcion: 'Órgano de línea responsable del planeamiento urbano, catastro y ejecución de obras.',
  },
  {
    sigla: 'GRT',
    nombre: 'Gerencia de Rentas y Tributación',
    descripcion: 'Órgano de línea encargado de la administración tributaria y recaudación municipal.',
  },
  {
    sigla: 'GAJ',
    nombre: 'Gerencia de Asesoría Jurídica',
    descripcion: 'Órgano de asesoramiento legal y normativo de la municipalidad.',
  },
  {
    sigla: 'OTI',
    nombre: 'Oficina de Tecnologías de la Información',
    descripcion: 'Unidad orgánica responsable de la infraestructura tecnológica y sistemas digitales.',
  },
  {
    sigla: 'ARC',
    nombre: 'Archivo Central',
    descripcion: 'Órgano encargado de la custodia, conservación y digitalización del acervo documental.',
  },
  {
    sigla: 'DDC',
    nombre: 'Defensa Civil',
    descripcion: 'Unidad orgánica encargada de la gestión del riesgo de desastres e inspecciones técnicas.',
  },
];

const TIPOS_DOCUMENTO: readonly TipoDocumentoSeed[] = [
  { codigo: 'RES', nombre: 'Resolución', requiereOcr: true },
  { codigo: 'INF', nombre: 'Informe Técnico', requiereOcr: true },
  { codigo: 'OFI', nombre: 'Oficio', requiereOcr: true },
  { codigo: 'MEM', nombre: 'Memorando', requiereOcr: true },
  { codigo: 'CAR', nombre: 'Carta', requiereOcr: true },
  { codigo: 'ACT', nombre: 'Acta', requiereOcr: true },
  { codigo: 'CON', nombre: 'Contrato', requiereOcr: true },
  { codigo: 'PLA', nombre: 'Plano/Anexo', requiereOcr: false },
];

async function main(): Promise<void> {
  console.log('Iniciando seed de MDM Archivo Digital (Municipalidad Distrital de Marcona)...');

  // 1. Roles
  const rolesMap = new Map<string, number>();
  for (const role of ROLES) {
    const record = await prisma.role.upsert({
      where: { codigo: role.codigo },
      update: {
        nombre: role.nombre,
        descripcion: role.descripcion,
        activo: true,
      },
      create: {
        codigo: role.codigo,
        nombre: role.nombre,
        descripcion: role.descripcion,
        activo: true,
      },
    });
    rolesMap.set(record.codigo, record.id);
  }
  console.log(`✔ ${rolesMap.size} roles sincronizados.`);

  // 2. Permisos y asignación por rol (matriz RBAC inicial)
  const adminRoleId = rolesMap.get('ADMIN');
  if (!adminRoleId) {
    throw new Error('No se encontró el rol ADMIN tras el upsert.');
  }

  const permisosMap = new Map<string, number>();
  for (const permiso of PERMISOS) {
    const record = await prisma.permiso.upsert({
      where: { codigo: permiso.codigo },
      update: {
        modulo: permiso.modulo,
        descripcion: permiso.descripcion,
      },
      create: {
        codigo: permiso.codigo,
        modulo: permiso.modulo,
        descripcion: permiso.descripcion,
      },
    });
    permisosMap.set(record.codigo, record.id);
  }

  for (const [rolCodigo, codigosPermisos] of Object.entries(PERMISOS_POR_ROL)) {
    const rolId = rolesMap.get(rolCodigo);
    if (!rolId) {
      throw new Error(`No se encontró el rol ${rolCodigo} para asignar permisos.`);
    }

    for (const permisoCodigo of codigosPermisos) {
      const permisoId = permisosMap.get(permisoCodigo);
      if (!permisoId) {
        throw new Error(`Permiso desconocido en matriz seed: ${permisoCodigo}`);
      }

      await prisma.rolPermiso.upsert({
        where: {
          rolId_permisoId: {
            rolId,
            permisoId,
          },
        },
        update: {},
        create: {
          rolId,
          permisoId,
        },
      });
    }
  }
  console.log(`✔ ${permisosMap.size} permisos sincronizados y matriz RBAC asignada a los 5 roles.`);

  // 3. Estructura Orgánica Municipal (jerárquica)
  const alc = await prisma.departamento.upsert({
    where: { sigla: 'ALC' },
    update: {
      nombre: 'Alcaldía',
      descripcion: 'Máximo órgano ejecutivo de la Municipalidad Distrital de Marcona.',
      padreId: null,
      activo: true,
    },
    create: {
      sigla: 'ALC',
      nombre: 'Alcaldía',
      descripcion: 'Máximo órgano ejecutivo de la Municipalidad Distrital de Marcona.',
      padreId: null,
      activo: true,
    },
  });

  const gm = await prisma.departamento.upsert({
    where: { sigla: 'GM' },
    update: {
      nombre: 'Gerencia Municipal',
      descripcion: 'Órgano de dirección administrativa y operativa de la municipalidad.',
      padreId: alc.id,
      activo: true,
    },
    create: {
      sigla: 'GM',
      nombre: 'Gerencia Municipal',
      descripcion: 'Órgano de dirección administrativa y operativa de la municipalidad.',
      padreId: alc.id,
      activo: true,
    },
  });

  const deptosMap = new Map<string, number>([
    [alc.sigla, alc.id],
    [gm.sigla, gm.id],
  ]);

  for (const depto of DEPARTAMENTOS_HIJOS_GM) {
    const record = await prisma.departamento.upsert({
      where: { sigla: depto.sigla },
      update: {
        nombre: depto.nombre,
        descripcion: depto.descripcion,
        padreId: gm.id,
        activo: true,
      },
      create: {
        sigla: depto.sigla,
        nombre: depto.nombre,
        descripcion: depto.descripcion,
        padreId: gm.id,
        activo: true,
      },
    });
    deptosMap.set(record.sigla, record.id);
  }
  console.log(`✔ ${deptosMap.size} departamentos jerárquicos sincronizados.`);

  // 4. Tipos de documento base
  for (const tipo of TIPOS_DOCUMENTO) {
    await prisma.tipoDocumento.upsert({
      where: { codigo: tipo.codigo },
      update: {
        nombre: tipo.nombre,
        requiereOcr: tipo.requiereOcr,
        activo: true,
      },
      create: {
        codigo: tipo.codigo,
        nombre: tipo.nombre,
        requiereOcr: tipo.requiereOcr,
        activo: true,
      },
    });
  }
  console.log(`✔ ${TIPOS_DOCUMENTO.length} tipos de documento sincronizados.`);

  // 5. Usuario Administrador inicial
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'AdminMarcona2026!';
  const passwordHash = await argon2.hash(adminPassword, {
    type: argon2.argon2id,
  });

  const adminUser = await prisma.usuario.upsert({
    where: { correo: 'admin@munimarcona.gob.pe' },
    update: {
      rolId: adminRoleId,
      dni: '00000001',
      nombres: 'Administrador',
      apellidos: 'MDM Marcona',
      cargo: 'Administrador del Sistema de Archivo Digital',
      activo: true,
      deletedAt: null,
    },
    create: {
      rolId: adminRoleId,
      dni: '00000001',
      nombres: 'Administrador',
      apellidos: 'MDM Marcona',
      correo: 'admin@munimarcona.gob.pe',
      passwordHash,
      cargo: 'Administrador del Sistema de Archivo Digital',
      activo: true,
    },
  });

  const otiId = deptosMap.get('OTI');
  const arcId = deptosMap.get('ARC');

  if (!otiId || !arcId) {
    throw new Error('No se encontraron los departamentos OTI y ARC para vincular al administrador.');
  }

  for (const departamentoId of [otiId, arcId]) {
    await prisma.usuarioDepartamento.upsert({
      where: {
        usuarioId_departamentoId: {
          usuarioId: adminUser.id,
          departamentoId,
        },
      },
      update: {
        esJefeArea: true,
      },
      create: {
        usuarioId: adminUser.id,
        departamentoId,
        esJefeArea: true,
      },
    });
  }

  console.log(`✔ Usuario administrador (${adminUser.correo}) vinculado como jefe de área en OTI y ARC.`);
  console.log('Seed completado exitosamente.');
}

main()
  .catch((error: unknown) => {
    console.error('Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
