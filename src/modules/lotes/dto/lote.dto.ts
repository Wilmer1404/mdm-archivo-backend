import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoLote } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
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
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class QueryLotesDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filtrar por año documental', example: 2023 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  anioDocumental?: number;

  @ApiPropertyOptional({ description: 'Filtrar por ID de departamento', example: 8 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departamentoId?: number;

  @ApiPropertyOptional({ enum: EstadoLote, example: EstadoLote.EN_PROCESO })
  @IsOptional()
  @IsEnum(EstadoLote)
  estado?: EstadoLote;

  @ApiPropertyOptional({ description: 'Filtrar por UUID del responsable' })
  @IsOptional()
  @IsUUID()
  responsableId?: string;

  @ApiPropertyOptional({
    description: 'Buscar por código de lote o ubicación física',
    example: 'LOT-2023',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class CreateLoteDto {
  @ApiProperty({
    description: 'Código único del lote de digitalización',
    example: 'LOT-2023-GDU-001',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(3, 50)
  codigoLote: string;

  @ApiProperty({
    description: 'Año documental al que pertenecen las cajas/archivadores',
    example: 2023,
  })
  @IsInt()
  @Min(1950)
  @Max(2100)
  anioDocumental: number;

  @ApiPropertyOptional({
    description: 'ID del departamento propietario del acervo físico',
    example: 4,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_o: CreateLoteDto, v: unknown) => v !== null)
  @IsInt()
  @Min(1)
  departamentoId?: number | null;

  @ApiPropertyOptional({
    description: 'Ubicación física en el archivo central (anaquel/caja)',
    example: 'Anaquel B-04 / Caja 12 — Archivo Central Marcona',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(255)
  ubicacionFisica?: string;

  @ApiPropertyOptional({
    description: 'Cantidad estimada de documentos a digitalizar en el lote',
    example: 150,
    default: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  totalEstimado?: number = 0;

  @ApiPropertyOptional({
    description: 'UUID del responsable (si se omite, se asigna el usuario autenticado)',
  })
  @IsOptional()
  @IsUUID()
  responsableId?: string;
}

export class UpdateLoteDto {
  @ApiPropertyOptional({ nullable: true, example: 'Anaquel B-04 / Caja 15' })
  @IsOptional()
  @ValidateIf((_o: UpdateLoteDto, v: unknown) => v !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(255)
  ubicacionFisica?: string | null;

  @ApiPropertyOptional({ example: 200 })
  @IsOptional()
  @IsInt()
  @Min(0)
  totalEstimado?: number;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @IsInt()
  @Min(0)
  totalProcesado?: number;

  @ApiPropertyOptional({ nullable: true, example: 4 })
  @IsOptional()
  @ValidateIf((_o: UpdateLoteDto, v: unknown) => v !== null)
  @IsInt()
  @Min(1)
  departamentoId?: number | null;

  @ApiPropertyOptional({ description: 'UUID del responsable' })
  @IsOptional()
  @IsUUID()
  responsableId?: string;

  @ApiPropertyOptional({ enum: EstadoLote, example: EstadoLote.EN_PROCESO })
  @IsOptional()
  @IsEnum(EstadoLote)
  estado?: EstadoLote;
}
