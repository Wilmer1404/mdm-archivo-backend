import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NivelAccesoDocumento } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

function parseDepartamentosIds(value: unknown): unknown {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value.map((item) => Number(item));
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return undefined;
    }
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => Number(item));
        }
      } catch {
        return value;
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .map((item) => Number(item));
  }

  if (typeof value === 'number') {
    return [value];
  }

  return value;
}

export class UploadDocumentosDto {
  @ApiPropertyOptional({
    description: 'ID del tipo de documento (catálogo tipos_documento)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tipoDocumentoId?: number;

  @ApiPropertyOptional({
    description: 'Número oficial del documento (ej. RES-045-2026-MDM)',
    example: 'INF-012-2026-GDU-MDM',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined,
  )
  @IsString()
  @MaxLength(80)
  numeroDocumento?: string;

  @ApiPropertyOptional({
    description: 'Título descriptivo (si se omite, se deriva del nombre original del archivo)',
    example: 'Informe Técnico de Inspección de Obra',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined,
  )
  @IsString()
  @MaxLength(300)
  titulo?: string;

  @ApiPropertyOptional({
    description: 'Fecha de emisión del documento (ISO YYYY-MM-DD)',
    example: '2026-03-18',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined,
  )
  @IsDateString()
  fechaEmision?: string;

  @ApiPropertyOptional({
    description:
      'IDs de departamentos con visibilidad restringida sobre el documento (acepta CSV "4,6" o JSON "[4,6]")',
    type: [Number],
    example: [4],
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => parseDepartamentosIds(value))
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  departamentosIds?: number[];
}

export class UploadVersionDto {
  @ApiProperty({
    description: 'Motivo obligatorio de la nueva versión del documento',
    example: 'Corrección de firma digital y actualización de anexos técnicos.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 1000)
  motivoCambio: string;
}

export type ModoUrlSegura = 'previsualizar' | 'descargar';

export class QueryUrlSeguraDto {
  @ApiPropertyOptional({
    description: 'Modo de entrega de la URL prefirmada',
    enum: ['previsualizar', 'descargar'],
    default: 'previsualizar',
    example: 'previsualizar',
  })
  @IsOptional()
  @IsIn(['previsualizar', 'descargar'])
  modo: ModoUrlSegura = 'previsualizar';

  @ApiPropertyOptional({
    description: 'Número de versión histórica específica (por defecto la versión actual)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}

export class DocumentoDepartamentoAccesoItemDto {
  @ApiProperty({ description: 'ID del departamento municipal', example: 4 })
  @IsInt()
  @Min(1)
  departamentoId: number;

  @ApiProperty({
    description: 'Nivel de acceso otorgado al departamento sobre el documento',
    enum: NivelAccesoDocumento,
    example: NivelAccesoDocumento.DESCARGA,
  })
  @IsEnum(NivelAccesoDocumento)
  nivelAcceso: NivelAccesoDocumento;
}

export class UpdateDocumentoDepartamentosDto {
  @ApiProperty({
    description:
      'Lista de departamentos con acceso granular (enviar array vacío [] para volver a heredar del expediente padre)',
    type: [DocumentoDepartamentoAccesoItemDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DocumentoDepartamentoAccesoItemDto)
  departamentos: DocumentoDepartamentoAccesoItemDto[];
}
