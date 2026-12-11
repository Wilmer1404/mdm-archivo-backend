import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EstadoExpediente,
  NivelConfidencialidad,
  PrioridadExpediente,
  TipoVinculoDepartamento,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class ExpedienteDepartamentoInputDto {
  @ApiProperty({ description: 'ID del departamento municipal', example: 4 })
  @IsInt()
  @Min(1)
  departamentoId: number;

  @ApiProperty({
    description: 'Tipo de vínculo del departamento con el expediente',
    enum: TipoVinculoDepartamento,
    example: TipoVinculoDepartamento.PROPIETARIO,
  })
  @IsEnum(TipoVinculoDepartamento)
  tipoVinculo: TipoVinculoDepartamento;

  @ApiPropertyOptional({
    description: 'Permite editar metadatos y subir documentos al expediente',
    example: true,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  puedeEditar?: boolean;
}

export class CreateExpedienteDto {
  @ApiPropertyOptional({
    description:
      'Código único del expediente. Si se omite, se autogenera EXP-{ANIO}-{CORRELATIVO}-MDM',
    example: 'EXP-2026-000001-MDM',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(3, 50)
  codigoExpediente?: string;

  @ApiPropertyOptional({
    description: 'Año documental del expediente (por defecto el año en curso)',
    example: 2026,
  })
  @IsOptional()
  @IsInt()
  @Min(1950)
  @Max(2100)
  anio?: number;

  @ApiProperty({
    description: 'Asunto o sumilla del expediente',
    example: 'Solicitud de Licencia de Edificación Modalidad B — Av. San Martín 450',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 500)
  asunto: string;

  @ApiPropertyOptional({
    description: 'Descripción extendida u observaciones del expediente',
    example: 'Expediente ingresado por Mesa de Partes con planos y memoria descriptiva.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(5000)
  descripcion?: string;

  @ApiPropertyOptional({ description: 'UUID del administrado solicitante', nullable: true })
  @IsOptional()
  @ValidateIf((_o: CreateExpedienteDto, v: unknown) => v !== null)
  @IsUUID()
  administradoId?: string | null;

  @ApiPropertyOptional({ description: 'UUID del lote de digitalización histórica', nullable: true })
  @IsOptional()
  @ValidateIf((_o: CreateExpedienteDto, v: unknown) => v !== null)
  @IsUUID()
  loteId?: string | null;

  @ApiPropertyOptional({
    enum: PrioridadExpediente,
    default: PrioridadExpediente.NORMAL,
    example: PrioridadExpediente.ALTA,
  })
  @IsOptional()
  @IsEnum(PrioridadExpediente)
  prioridad?: PrioridadExpediente = PrioridadExpediente.NORMAL;

  @ApiPropertyOptional({
    enum: EstadoExpediente,
    default: EstadoExpediente.REGISTRADO,
    example: EstadoExpediente.REGISTRADO,
  })
  @IsOptional()
  @IsEnum(EstadoExpediente)
  estado?: EstadoExpediente = EstadoExpediente.REGISTRADO;

  @ApiPropertyOptional({
    enum: NivelConfidencialidad,
    default: NivelConfidencialidad.INTERNO,
    example: NivelConfidencialidad.INTERNO,
  })
  @IsOptional()
  @IsEnum(NivelConfidencialidad)
  nivelConfidencialidad?: NivelConfidencialidad = NivelConfidencialidad.INTERNO;

  @ApiPropertyOptional({ description: 'Cantidad total de folios físicos', example: 24, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  foliosTotales?: number = 0;

  @ApiPropertyOptional({
    description: 'Fecha de emisión del documento origen (ISO 8601 YYYY-MM-DD)',
    example: '2026-03-15',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_o: CreateExpedienteDto, v: unknown) => v !== null)
  @IsDateString()
  fechaDocumentoOrigen?: string | null;

  @ApiPropertyOptional({
    description:
      'Departamentos vinculados inicialmente (si se omite, se asigna el primer departamento del usuario como PROPIETARIO)',
    type: [ExpedienteDepartamentoInputDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExpedienteDepartamentoInputDto)
  departamentos?: ExpedienteDepartamentoInputDto[];

  @ApiPropertyOptional({
    description: 'IDs de etiquetas clasificadoras',
    type: [Number],
    example: [1],
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  etiquetasIds?: number[];
}

export class UpdateExpedienteDto {
  @ApiPropertyOptional({ example: 'Solicitud de Licencia de Edificación — Actualizado' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 500)
  asunto?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_o: UpdateExpedienteDto, v: unknown) => v !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(5000)
  descripcion?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_o: UpdateExpedienteDto, v: unknown) => v !== null)
  @IsUUID()
  administradoId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_o: UpdateExpedienteDto, v: unknown) => v !== null)
  @IsUUID()
  loteId?: string | null;

  @ApiPropertyOptional({ enum: PrioridadExpediente })
  @IsOptional()
  @IsEnum(PrioridadExpediente)
  prioridad?: PrioridadExpediente;

  @ApiPropertyOptional({ enum: EstadoExpediente })
  @IsOptional()
  @IsEnum(EstadoExpediente)
  estado?: EstadoExpediente;

  @ApiPropertyOptional({ enum: NivelConfidencialidad })
  @IsOptional()
  @IsEnum(NivelConfidencialidad)
  nivelConfidencialidad?: NivelConfidencialidad;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @IsInt()
  @Min(0)
  foliosTotales?: number;

  @ApiPropertyOptional({ nullable: true, example: '2026-03-15' })
  @IsOptional()
  @ValidateIf((_o: UpdateExpedienteDto, v: unknown) => v !== null)
  @IsDateString()
  fechaDocumentoOrigen?: string | null;

  @ApiPropertyOptional({
    description: 'Reemplaza la lista completa de etiquetas del expediente',
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  etiquetasIds?: number[];
}

export class QueryExpedientesDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Buscar en código o asunto del expediente' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({ description: 'Filtrar por año', example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  anio?: number;

  @ApiPropertyOptional({ enum: EstadoExpediente })
  @IsOptional()
  @IsEnum(EstadoExpediente)
  estado?: EstadoExpediente;

  @ApiPropertyOptional({ enum: PrioridadExpediente })
  @IsOptional()
  @IsEnum(PrioridadExpediente)
  prioridad?: PrioridadExpediente;

  @ApiPropertyOptional({ description: 'Filtrar por ID de departamento vinculado' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departamentoId?: number;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de administrado' })
  @IsOptional()
  @IsUUID()
  administradoId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de lote de digitalización' })
  @IsOptional()
  @IsUUID()
  loteId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por ID de etiqueta' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  etiquetaId?: number;

  @ApiPropertyOptional({
    description: 'Filtrar expedientes que contengan documentos con esta extensión (ej. pdf, png)',
    example: 'pdf',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/^\./, '').toLowerCase() : value,
  )
  @IsString()
  @MaxLength(15)
  extension?: string;
}

export class AsignarDepartamentoExpedienteDto {
  @ApiProperty({ description: 'ID del departamento municipal', example: 5 })
  @IsInt()
  @Min(1)
  departamentoId: number;

  @ApiProperty({
    enum: TipoVinculoDepartamento,
    example: TipoVinculoDepartamento.ASIGNADO,
  })
  @IsEnum(TipoVinculoDepartamento)
  tipoVinculo: TipoVinculoDepartamento;

  @ApiPropertyOptional({
    description: 'Indica si el departamento puede editar el expediente y subir documentos',
    default: false,
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  puedeEditar?: boolean = false;
}
