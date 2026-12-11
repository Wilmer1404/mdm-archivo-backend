import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoExpediente } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

function parseIntArrayQuery(value: unknown): unknown {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const rawList = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [value];

  const parsed = rawList
    .map((item) => String(item).trim())
    .filter((item) => item.length > 0)
    .map((item) => Number(item));

  return parsed.length > 0 ? parsed : undefined;
}

function parseExtArrayQuery(value: unknown): unknown {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const rawList = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [value];

  const parsed = rawList
    .map((item) => String(item).trim().replace(/^\./, '').toLowerCase())
    .filter((item) => item.length > 0);

  return parsed.length > 0 ? Array.from(new Set(parsed)) : undefined;
}

export class QueryBusquedaDto {
  @ApiProperty({
    description: 'Consulta de búsqueda Full-Text (tolera tildes, plurales y códigos parciales)',
    example: 'resolucion licencias mercado',
    minLength: 2,
    maxLength: 200,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 200, { message: 'El término de búsqueda q debe tener entre 2 y 200 caracteres' })
  q: string;

  @ApiPropertyOptional({
    description: 'Año mínimo del expediente (inclusive)',
    example: 2020,
    minimum: 1990,
    maximum: 2100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1990)
  @Max(2100)
  anioDesde?: number;

  @ApiPropertyOptional({
    description: 'Año máximo del expediente (inclusive)',
    example: 2026,
    minimum: 1990,
    maximum: 2100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1990)
  @Max(2100)
  anioHasta?: number;

  @ApiPropertyOptional({
    description: 'Filtrar por IDs de departamentos (acepta ?departamentoIds=4,6 o repetidos)',
    type: [Number],
    example: [4, 6],
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => parseIntArrayQuery(value))
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  departamentoIds?: number[];

  @ApiPropertyOptional({
    description: 'Filtrar por extensiones de archivo (ej. pdf,docx,png)',
    type: [String],
    example: ['pdf', 'docx'],
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => parseExtArrayQuery(value))
  @IsArray()
  @IsString({ each: true })
  extensiones?: string[];

  @ApiPropertyOptional({
    description: 'Filtrar por estado del expediente',
    enum: EstadoExpediente,
  })
  @IsOptional()
  @IsEnum(EstadoExpediente)
  estadoExpediente?: EstadoExpediente;

  @ApiPropertyOptional({
    description: 'Si es true, busca exclusivamente en texto indexado OCR/Tika de documentos INDEXADOS',
    default: false,
    example: false,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean()
  soloOcr?: boolean = false;

  @ApiPropertyOptional({
    description: 'Número de página (base 1)',
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Cantidad de resultados por página (máx. 50)',
    default: 20,
    minimum: 1,
    maximum: 50,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}
