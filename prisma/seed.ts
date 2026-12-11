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

interface SubunidadSeed {
  sigla: string;
  nombre: string;
  descripcion: string;
}

interface OrganoNivel1Seed {
  sigla: string;
  nombre: string;
  descripcion: string;
  subunidades: readonly SubunidadSeed[];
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

const ESTRUCTURA_ORGANICA_MARCONA: readonly OrganoNivel1Seed[] = [
  {
    sigla: 'ALC',
    nombre: 'Alcaldía',
    descripcion: 'Órgano ejecutivo de más alto nivel de la Municipalidad Distrital de Marcona.',
    subunidades: [],
  },
  {
    sigla: 'GM',
    nombre: 'Gerencia Municipal',
    descripcion: 'Órgano de dirección administrativa y operativa de la municipalidad.',
    subunidades: [],
  },
  {
    sigla: 'PP',
    nombre: 'Procuraduría Pública',
    descripcion: 'Órgano encargado de la defensa jurídica de los intereses y derechos municipales.',
    subunidades: [],
  },
  {
    sigla: 'OII',
    nombre: 'Oficina de Integridad Institucional',
    descripcion: 'Unidad orgánica encargada de la promoción de la ética pública, transparencia e integridad.',
    subunidades: [],
  },
  {
    sigla: 'OGACGD',
    nombre: 'Oficina General de Atención al Ciudadano y Gestión Documentaria',
    descripcion: 'Órgano de apoyo encargado de la atención ciudadana, trámite documentario, archivo e imagen institucional.',
    subunidades: [
      {
        sigla: 'OTDA',
        nombre: 'Oficina de Trámite Documentario y Archivo',
        descripcion: 'Unidad orgánica responsable de la gestión documental, custodia y archivo institucional.',
      },
      {
        sigla: 'MDP',
        nombre: 'Mesa de Partes',
        descripcion: 'Unidad encargada de la recepción, registro y derivación inicial de expedientes.',
      },
      {
        sigla: 'II',
        nombre: 'Imagen Institucional',
        descripcion: 'Unidad responsable de la comunicación institucional, protocolo y relaciones públicas.',
      },
    ],
  },
  {
    sigla: 'OGAJ',
    nombre: 'Oficina General de Asesoría Jurídica',
    descripcion: 'Órgano de asesoramiento legal y normativo de la Municipalidad Distrital de Marcona.',
    subunidades: [],
  },
  {
    sigla: 'OGA',
    nombre: 'Oficina General de Administración',
    descripcion: 'Órgano de apoyo encargado de la administración financiera, logística, recursos humanos y TI.',
    subunidades: [
      {
        sigla: 'ORH',
        nombre: 'Oficina de Recursos Humanos',
        descripcion: 'Unidad responsable de la gestión del talento humano, planillas y relaciones laborales.',
      },
      {
        sigla: 'OACPSG',
        nombre: 'Oficina de Abastecimiento, Control Patrimonial y Servicios Generales',
        descripcion: 'Unidad encargada de contrataciones, logística, almacén, control patrimonial y servicios generales.',
      },
      {
        sigla: 'OT',
        nombre: 'Oficina de Tesorería',
        descripcion: 'Unidad encargada de la administración de fondos, pagos y recaudación financiera.',
      },
      {
        sigla: 'OC',
        nombre: 'Oficina de Contabilidad',
        descripcion: 'Unidad encargada del registro contable, estados financieros e integración presupuestal.',
      },
      {
        sigla: 'OTI',
        nombre: 'Oficina de Tecnología de la Información',
        descripcion: 'Unidad orgánica responsable de la infraestructura tecnológica, redes y sistemas digitales.',
      },
    ],
  },
  {
    sigla: 'OGPP',
    nombre: 'Oficina General de Planeamiento y Presupuesto',
    descripcion: 'Órgano de asesoramiento en planeamiento estratégico, presupuesto público e inversiones.',
    subunidades: [
      {
        sigla: 'OPMGP',
        nombre: 'Oficina de Presupuesto y Modernización de la Gestión Pública',
        descripcion: 'Unidad responsable de la formulación presupuestal y modernización administrativa.',
      },
      {
        sigla: 'OPMI',
        nombre: 'Oficina de Programación Multianual de Inversiones',
        descripcion: 'Unidad encargada de la programación y seguimiento de la cartera multianual de inversiones.',
      },
    ],
  },
  {
    sigla: 'GAT',
    nombre: 'Gerencia de Administración Tributaria',
    descripcion: 'Órgano de línea responsable de la administración, recaudación y fiscalización tributaria.',
    subunidades: [
      {
        sigla: 'SRROC',
        nombre: 'Subgerencia de Registro, Recaudación y Orientación al Contribuyente',
        descripcion: 'Subgerencia encargada del padrón de contribuyentes, recaudación y orientación tributaria.',
      },
      {
        sigla: 'SFTA',
        nombre: 'Subgerencia de Fiscalización Tributaria y Administrativa',
        descripcion: 'Subgerencia encargada de las acciones de control y fiscalización tributaria y administrativa.',
      },
      {
        sigla: 'SEC',
        nombre: 'Subgerencia de Ejecución Coactiva',
        descripcion: 'Subgerencia encargada de los procedimientos de cobranza y ejecución coactiva municipal.',
      },
    ],
  },
  {
    sigla: 'GDE',
    nombre: 'Gerencia de Desarrollo Económico',
    descripcion: 'Órgano de línea encargado de promover el desarrollo económico local, comercio y pesca artesanal.',
    subunidades: [
      {
        sigla: 'SLCT',
        nombre: 'Subgerencia de Licencias, Comercialización y Turismo / Of. de Camal y Mercados',
        descripcion: 'Subgerencia responsable de licencias de funcionamiento, comercio, turismo, camal y mercados.',
      },
      {
        sigla: 'SAPAI',
        nombre: 'Subgerencia de Apoyo a la Pesca Artesanal e Inversiones',
        descripcion: 'Subgerencia encargada del fomento a la pesca artesanal y promoción de inversiones locales.',
      },
    ],
  },
  {
    sigla: 'GDTI',
    nombre: 'Gerencia de Desarrollo Territorial e Infraestructura',
    descripcion: 'Órgano de línea encargado del planeamiento urbano, catastro y ejecución de infraestructura.',
    subunidades: [
      {
        sigla: 'SGOP',
        nombre: 'Subgerencia de Obras Públicas',
        descripcion: 'Subgerencia responsable de la ejecución, supervisión y liquidación de obras públicas.',
      },
      {
        sigla: 'SGOPR',
        nombre: 'Subgerencia de Obras Privadas',
        descripcion: 'Subgerencia responsable de licencias de edificación, habilitaciones urbanas y control de obras privadas.',
      },
      {
        sigla: 'SGPUC',
        nombre: 'Subgerencia de Planeamiento Urbano y Catastro',
        descripcion: 'Subgerencia responsable del ordenamiento territorial, zonificación y catastro urbano.',
      },
      {
        sigla: 'SGFIP',
        nombre: 'Subgerencia de Fomento a la Inversión Privada',
        descripcion: 'Subgerencia encargada de promover alianzas y proyectos de inversión privada en el distrito.',
      },
      {
        sigla: 'SGEP',
        nombre: 'Subgerencia de Estudios y Proyectos',
        descripcion: 'Subgerencia responsable de la formulación y evaluación de expedientes técnicos y proyectos.',
      },
    ],
  },
  {
    sigla: 'GSMGA',
    nombre: 'Gerencia de Servicios Municipales y Gestión Ambiental',
    descripcion: 'Órgano de línea encargado de los servicios públicos locales, medio ambiente, seguridad y gestión del riesgo.',
    subunidades: [
      {
        sigla: 'SRCC',
        nombre: 'Subgerencia de Registro Civil - Cementerio',
        descripcion: 'Subgerencia responsable de los registros civiles y la administración del cementerio municipal.',
      },
      {
        sigla: 'SLPAV',
        nombre: 'Subgerencia de Limpieza Pública, Áreas Verdes',
        descripcion: 'Subgerencia encargada del servicio de limpieza pública, recojo de residuos y mantenimiento de áreas verdes.',
      },
      {
        sigla: 'SGGA',
        nombre: 'Subgerencia de Gestión Ambiental',
        descripcion: 'Subgerencia responsable de la gestión, vigilancia y fiscalización ambiental distrital.',
      },
      {
        sigla: 'SSTSV',
        nombre: 'Subgerencia de Serenazgo, Tránsito y Seguridad Vial',
        descripcion: 'Subgerencia encargada de la seguridad ciudadana, patrullaje, tránsito y seguridad vial.',
      },
      {
        sigla: 'SGRD',
        nombre: 'Subgerencia de Gestión de Riesgo y Desastres',
        descripcion: 'Subgerencia responsable de Defensa Civil, inspecciones ITSE y gestión del riesgo de desastres.',
      },
    ],
  },
  {
    sigla: 'GDS',
    nombre: 'Gerencia de Desarrollo Social',
    descripcion: 'Órgano de línea encargado de los programas sociales, salud, cultura, deporte y participación ciudadana.',
    subunidades: [
      {
        sigla: 'SSPS',
        nombre: 'Subgerencia de Salud y Programas Sociales',
        descripcion: 'Subgerencia responsable de la promoción de la salud y conducción de programas sociales municipales.',
      },
      {
        sigla: 'SCDPC',
        nombre: 'Subgerencia de Cultura, Deporte y Participación Ciudadana / Polideportivos',
        descripcion: 'Subgerencia responsable de actividades culturales, deportivas, polideportivos y participación vecinal.',
      },
    ],
  },
  {
    sigla: 'SEMSEEM',
    nombre: 'SEMSEEM',
    descripcion: 'Servicio Municipal de Servicios Eléctricos y Energéticos de Marcona.',
    subunidades: [],
  },
  {
    sigla: 'SEMAPAM',
    nombre: 'SEMAPAM',
    descripcion: 'Servicio Municipal de Agua Potable y Alcantarillado de Marcona.',
    subunidades: [],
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

  // 3. Estructura Orgánica Municipal Oficial (42 unidades: 15 de nivel 1 + 27 subunidades)
  const deptosMap = new Map<string, number>();
  const siglasOficiales: string[] = [];

  for (const organo of ESTRUCTURA_ORGANICA_MARCONA) {
    const padre = await prisma.departamento.upsert({
      where: { sigla: organo.sigla },
      update: {
        nombre: organo.nombre,
        descripcion: organo.descripcion,
        padreId: null,
        activo: true,
      },
      create: {
        sigla: organo.sigla,
        nombre: organo.nombre,
        descripcion: organo.descripcion,
        padreId: null,
        activo: true,
      },
    });
    deptosMap.set(padre.sigla, padre.id);
    siglasOficiales.push(padre.sigla);

    for (const sub of organo.subunidades) {
      const hija = await prisma.departamento.upsert({
        where: { sigla: sub.sigla },
        update: {
          nombre: sub.nombre,
          descripcion: sub.descripcion,
          padreId: padre.id,
          activo: true,
        },
        create: {
          sigla: sub.sigla,
          nombre: sub.nombre,
          descripcion: sub.descripcion,
          padreId: padre.id,
          activo: true,
        },
      });
      deptosMap.set(hija.sigla, hija.id);
      siglasOficiales.push(hija.sigla);
    }
  }

  // Desactivar lógicamente siglas antiguas fuera del directorio oficial sin romper FKs
  const desactivados = await prisma.departamento.updateMany({
    where: {
      sigla: {
        notIn: siglasOficiales,
      },
      activo: true,
    },
    data: {
      activo: false,
    },
  });

  console.log(
    `✔ ${deptosMap.size} unidades orgánicas oficiales sincronizadas (15 órganos nivel 1 + 27 subunidades; ${desactivados.count} unidad(es) antigua(s) desactivada(s)).`,
  );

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
  const otdaId = deptosMap.get('OTDA');

  if (!otiId || !otdaId) {
    throw new Error('No se encontraron los departamentos OTI y OTDA para vincular al administrador.');
  }

  for (const departamentoId of [otiId, otdaId]) {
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

  console.log(`✔ Usuario administrador (${adminUser.correo}) vinculado como jefe de área en OTI y OTDA.`);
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
