import { Injectable } from '@nestjs/common';
import { Departamento, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryDepartamentosDto } from './dto/query-departamentos.dto';
import {
  DepartamentoDetailRecord,
  DepartamentoListRecord,
} from './mappers/departamentos.mapper';

const listInclude = {
  padre: {
    select: {
      id: true,
      sigla: true,
      nombre: true,
    },
  },
  _count: {
    select: {
      usuarios: true,
      expedientes: true,
      hijos: true,
    },
  },
} satisfies Prisma.DepartamentoInclude;

const detailInclude = {
  padre: {
    select: {
      id: true,
      sigla: true,
      nombre: true,
      activo: true,
    },
  },
  hijos: {
    select: {
      id: true,
      sigla: true,
      nombre: true,
      activo: true,
    },
    orderBy: {
      nombre: 'asc',
    },
  },
  usuarios: {
    where: {
      usuario: {
        deletedAt: null,
      },
    },
    include: {
      usuario: {
        select: {
          id: true,
          dni: true,
          nombres: true,
          apellidos: true,
          correo: true,
          cargo: true,
          activo: true,
        },
      },
    },
    orderBy: {
      esJefeArea: 'desc',
    },
  },
  _count: {
    select: {
      expedientes: true,
    },
  },
} satisfies Prisma.DepartamentoInclude;

@Injectable()
export class DepartamentosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryDepartamentosDto): Promise<DepartamentoListRecord[]> {
    const where: Prisma.DepartamentoWhereInput = {};

    if (query.activo !== undefined) {
      where.activo = query.activo;
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { sigla: { contains: term, mode: 'insensitive' } },
        { nombre: { contains: term, mode: 'insensitive' } },
      ];
    }

    return this.prisma.departamento.findMany({
      where,
      orderBy: [{ padreId: 'asc' }, { nombre: 'asc' }],
      include: listInclude,
    });
  }

  async findAllForTree(onlyActive: boolean): Promise<DepartamentoListRecord[]> {
    return this.prisma.departamento.findMany({
      where: onlyActive ? { activo: true } : undefined,
      orderBy: { id: 'asc' },
      include: listInclude,
    });
  }

  async findAllHierarchyLinks(): Promise<{ id: number; padreId: number | null }[]> {
    return this.prisma.departamento.findMany({
      select: {
        id: true,
        padreId: true,
      },
    });
  }

  async findByIdDetail(id: number): Promise<DepartamentoDetailRecord | null> {
    return this.prisma.departamento.findUnique({
      where: { id },
      include: detailInclude,
    });
  }

  async findById(id: number): Promise<Departamento | null> {
    return this.prisma.departamento.findUnique({
      where: { id },
    });
  }

  async findBySigla(sigla: string): Promise<Departamento | null> {
    return this.prisma.departamento.findUnique({
      where: { sigla },
    });
  }

  async countActiveChildren(padreId: number): Promise<number> {
    return this.prisma.departamento.count({
      where: {
        padreId,
        activo: true,
      },
    });
  }

  async create(data: {
    sigla: string;
    nombre: string;
    padreId: number | null;
    descripcion: string | null;
  }): Promise<DepartamentoListRecord> {
    return this.prisma.departamento.create({
      data,
      include: listInclude,
    });
  }

  async update(
    id: number,
    data: Prisma.DepartamentoUncheckedUpdateInput,
  ): Promise<DepartamentoListRecord> {
    return this.prisma.departamento.update({
      where: { id },
      data,
      include: listInclude,
    });
  }
}
