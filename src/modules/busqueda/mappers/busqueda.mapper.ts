import { EstadoExpediente, EstadoIndexacion, MetodoExtraccion } from '@prisma/client';

export interface BusquedaDepartamentoChip {
  id: number;
  sigla: string;
  nombre: string;
}

export interface BusquedaItemResponse {
  documentoId: string;
  expedienteId: string;
  codigoExpediente: string;
  anio: number;
  asunto: string;
  estadoExpediente: EstadoExpediente;
  titulo: string;
  numeroDocumento: string | null;
  nombreOriginal: string;
  extension: string;
  mimeType: string;
  tamanoBytes: number;
  estadoIndexacion: EstadoIndexacion;
  metodoExtraccion: MetodoExtraccion | null;
  relevancia: number;
  porcentajeCoincidencia: number;
  fragmento: string;
  departamentos: BusquedaDepartamentoChip[];
  creadoEn: string;
}

export interface FacetAnioItem {
  anio: number;
  total: number;
}

export interface FacetExtensionItem {
  extension: string;
  total: number;
}

export interface FacetDepartamentoItem {
  id: number;
  sigla: string;
  nombre: string;
  total: number;
}

export interface BusquedaFacetsResponse {
  porAnio: FacetAnioItem[];
  porExtension: FacetExtensionItem[];
  porDepartamento: FacetDepartamentoItem[];
}

export interface BusquedaResponse {
  items: BusquedaItemResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  elapsedMs: number;
  facets: BusquedaFacetsResponse;
}
