import {
  Administrado,
  Etiqueta,
  TipoDocumento,
  TipoDocumentoIdentidad,
  TipoPersona,
} from '@prisma/client';

export interface AdministradoResponse {
  id: string;
  tipoPersona: TipoPersona;
  tipoDocumento: TipoDocumentoIdentidad;
  numeroDocumento: string;
  nombreRazonSocial: string;
  telefono: string | null;
  correo: string | null;
  direccion: string | null;
  creadoEn: string;
}

export interface TipoDocumentoResponse {
  id: number;
  codigo: string;
  nombre: string;
  requiereOcr: boolean;
  activo: boolean;
}

export interface EtiquetaResponse {
  id: number;
  nombre: string;
  colorHex: string;
}

export class CatalogosMapper {
  static toAdministradoResponse(record: Administrado): AdministradoResponse {
    return {
      id: record.id,
      tipoPersona: record.tipoPersona,
      tipoDocumento: record.tipoDocumento,
      numeroDocumento: record.numeroDocumento,
      nombreRazonSocial: record.nombreRazonSocial,
      telefono: record.telefono,
      correo: record.correo,
      direccion: record.direccion,
      creadoEn: record.creadoEn.toISOString(),
    };
  }

  static toTipoDocumentoResponse(record: TipoDocumento): TipoDocumentoResponse {
    return {
      id: record.id,
      codigo: record.codigo,
      nombre: record.nombre,
      requiereOcr: record.requiereOcr,
      activo: record.activo,
    };
  }

  static toEtiquetaResponse(record: Etiqueta): EtiquetaResponse {
    return {
      id: record.id,
      nombre: record.nombre,
      colorHex: record.colorHex,
    };
  }
}
