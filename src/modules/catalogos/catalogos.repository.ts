import { Injectable } from '@nestjs/common';
import {
  Administrado,
  Etiqueta,
  Prisma,
  TipoDocumento,
  TipoDocumentoIdentidad,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QueryAdministradosDto } from './dto/administrado.dto';

@Injectable()
export class CatalogosRepository {
  constructor(private readonly prisma: PrismaService) {}

  // --- Administrados ---

  async findAdministradosPaginated(
    query: QueryAdministradosDto,
  ): Promise<{ items: Administrado[]; total: number }> {
    const where: Prisma.AdministradoWhereInput = {};

    if (query.tipoPersona) {
      where.tipoPersona = query.tipoPersona;
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { numeroDocumento: { contains: term, mode: 'insensitive' } },
        { nombreRazonSocial: { contains: term, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.administrado.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { nombreRazonSocial: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.administrado.count({ where }),
    ]);

    return { items, total };
  }

  async findAdministradoById(id: string): Promise<Administrado | null> {
    return this.prisma.administrado.findUnique({ where: { id } });
  }

  async findAdministradoByDoc(
    tipoDocumento: TipoDocumentoIdentidad,
    numeroDocumento: string,
  ): Promise<Administrado | null> {
    return this.prisma.administrado.findUnique({
      where: {
        tipoDocumento_numeroDocumento: {
          tipoDocumento,
          numeroDocumento,
        },
      },
    });
  }

  async createAdministrado(data: Prisma.AdministradoCreateInput): Promise<Administrado> {
    return this.prisma.administrado.create({ data });
  }

  async updateAdministrado(
    id: string,
    data: Prisma.AdministradoUpdateInput,
  ): Promise<Administrado> {
    return this.prisma.administrado.update({ where: { id }, data });
  }

  // --- Tipos de Documento ---

  async findTiposDocumento(activo?: boolean): Promise<TipoDocumento[]> {
    return this.prisma.tipoDocumento.findMany({
      where: activo !== undefined ? { activo } : undefined,
      orderBy: { nombre: 'asc' },
    });
  }

  async findTipoDocumentoById(id: number): Promise<TipoDocumento | null> {
    return this.prisma.tipoDocumento.findUnique({ where: { id } });
  }

  async findTipoDocumentoByCodigo(codigo: string): Promise<TipoDocumento | null> {
    return this.prisma.tipoDocumento.findUnique({ where: { codigo } });
  }

  async createTipoDocumento(data: Prisma.TipoDocumentoCreateInput): Promise<TipoDocumento> {
    return this.prisma.tipoDocumento.create({ data });
  }

  async updateTipoDocumento(
    id: number,
    data: Prisma.TipoDocumentoUpdateInput,
  ): Promise<TipoDocumento> {
    return this.prisma.tipoDocumento.update({ where: { id }, data });
  }

  // --- Etiquetas ---

  async findEtiquetas(): Promise<Etiqueta[]> {
    return this.prisma.etiqueta.findMany({
      orderBy: { nombre: 'asc' },
    });
  }

  async findEtiquetaById(id: number): Promise<Etiqueta | null> {
    return this.prisma.etiqueta.findUnique({ where: { id } });
  }

  async findEtiquetaByNombre(nombre: string): Promise<Etiqueta | null> {
    return this.prisma.etiqueta.findFirst({
      where: {
        nombre: {
          equals: nombre,
          mode: 'insensitive',
        },
      },
    });
  }

  async createEtiqueta(data: Prisma.EtiquetaCreateInput): Promise<Etiqueta> {
    return this.prisma.etiqueta.create({ data });
  }

  async deleteEtiqueta(id: number): Promise<void> {
    await this.prisma.etiqueta.delete({ where: { id } });
  }
}
