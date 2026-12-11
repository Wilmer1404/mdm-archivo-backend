import { Prisma } from '@prisma/client';

export type DepartamentoListRecord = Prisma.DepartamentoGetPayload<{
  include: {
    padre: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
      };
    };
    _count: {
      select: {
        usuarios: true;
        expedientes: true;
        hijos: true;
      };
    };
  };
}>;

export type DepartamentoDetailRecord = Prisma.DepartamentoGetPayload<{
  include: {
    padre: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
        activo: true;
      };
    };
    hijos: {
      select: {
        id: true;
        sigla: true;
        nombre: true;
        activo: true;
      };
      orderBy: {
        nombre: 'asc';
      };
    };
    usuarios: {
      where: {
        usuario: {
          deletedAt: null;
        };
      };
      include: {
        usuario: {
          select: {
            id: true;
            dni: true;
            nombres: true;
            apellidos: true;
            correo: true;
            cargo: true;
            activo: true;
          };
        };
      };
      orderBy: {
        esJefeArea: 'desc';
      };
    };
    _count: {
      select: {
        expedientes: true;
      };
    };
  };
}>;

export interface DepartamentoPadreResumen {
  id: number;
  sigla: string;
  nombre: string;
}

export interface DepartamentoResponse {
  id: number;
  padreId: number | null;
  sigla: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  creadoEn: string;
  padre: DepartamentoPadreResumen | null;
  _count: {
    usuarios: number;
    expedientes: number;
    hijos: number;
  };
}

export interface DepartamentoNodo {
  id: number;
  padreId: number | null;
  sigla: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  _count: {
    usuarios: number;
    expedientes: number;
  };
  hijos: DepartamentoNodo[];
}

export interface DepartamentoUsuarioResumen {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  correo: string;
  cargo: string | null;
  activo: boolean;
  esJefeArea: boolean;
  asignadoEn: string;
}

export interface DepartamentoDetailResponse {
  id: number;
  padreId: number | null;
  sigla: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  creadoEn: string;
  padre: {
    id: number;
    sigla: string;
    nombre: string;
    activo: boolean;
  } | null;
  hijos: {
    id: number;
    sigla: string;
    nombre: string;
    activo: boolean;
  }[];
  usuarios: DepartamentoUsuarioResumen[];
  _count: {
    usuarios: number;
    expedientes: number;
    hijos: number;
  };
}

export class DepartamentosMapper {
  static toListResponse(depto: DepartamentoListRecord): DepartamentoResponse {
    return {
      id: depto.id,
      padreId: depto.padreId,
      sigla: depto.sigla,
      nombre: depto.nombre,
      descripcion: depto.descripcion,
      activo: depto.activo,
      creadoEn: depto.creadoEn.toISOString(),
      padre: depto.padre
        ? {
            id: depto.padre.id,
            sigla: depto.padre.sigla,
            nombre: depto.padre.nombre,
          }
        : null,
      _count: {
        usuarios: depto._count.usuarios,
        expedientes: depto._count.expedientes,
        hijos: depto._count.hijos,
      },
    };
  }

  static toDetailResponse(depto: DepartamentoDetailRecord): DepartamentoDetailResponse {
    return {
      id: depto.id,
      padreId: depto.padreId,
      sigla: depto.sigla,
      nombre: depto.nombre,
      descripcion: depto.descripcion,
      activo: depto.activo,
      creadoEn: depto.creadoEn.toISOString(),
      padre: depto.padre
        ? {
            id: depto.padre.id,
            sigla: depto.padre.sigla,
            nombre: depto.padre.nombre,
            activo: depto.padre.activo,
          }
        : null,
      hijos: depto.hijos.map((hijo) => ({
        id: hijo.id,
        sigla: hijo.sigla,
        nombre: hijo.nombre,
        activo: hijo.activo,
      })),
      usuarios: depto.usuarios.map((ud) => ({
        id: ud.usuario.id,
        dni: ud.usuario.dni,
        nombres: ud.usuario.nombres,
        apellidos: ud.usuario.apellidos,
        correo: ud.usuario.correo,
        cargo: ud.usuario.cargo,
        activo: ud.usuario.activo,
        esJefeArea: ud.esJefeArea,
        asignadoEn: ud.asignadoEn.toISOString(),
      })),
      _count: {
        usuarios: depto.usuarios.length,
        expedientes: depto._count.expedientes,
        hijos: depto.hijos.length,
      },
    };
  }

  static buildTree(records: DepartamentoListRecord[]): DepartamentoNodo[] {
    const nodeMap = new Map<number, DepartamentoNodo>();

    for (const record of records) {
      nodeMap.set(record.id, {
        id: record.id,
        padreId: record.padreId,
        sigla: record.sigla,
        nombre: record.nombre,
        descripcion: record.descripcion,
        activo: record.activo,
        _count: {
          usuarios: record._count.usuarios,
          expedientes: record._count.expedientes,
        },
        hijos: [],
      });
    }

    const roots: DepartamentoNodo[] = [];

    for (const node of nodeMap.values()) {
      if (node.padreId !== null && nodeMap.has(node.padreId)) {
        const parent = nodeMap.get(node.padreId);
        if (parent) {
          parent.hijos.push(node);
        }
      } else {
        roots.push(node);
      }
    }

    const sortNodes = (nodes: DepartamentoNodo[]): void => {
      nodes.sort((a, b) => a.nombre.localeCompare(b.nombre));
      for (const node of nodes) {
        sortNodes(node.hijos);
      }
    };

    sortNodes(roots);
    return roots;
  }
}
