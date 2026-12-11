import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class QueryAuditoriaDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filtrar por UUID del usuario',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsUUID()
  usuarioId?: string;

  @ApiPropertyOptional({
    description: 'Filtrar por ID de departamento',
    example: 7,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departamentoId?: number;

  @ApiPropertyOptional({
    description: 'Filtrar por código de acción de auditoría',
    example: 'LOGIN',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  accion?: string;

  @ApiPropertyOptional({
    description: 'Filtrar por tipo de entidad auditada',
    example: 'Usuario',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  entidadTipo?: string;

  @ApiPropertyOptional({
    description: 'Fecha/hora inicial ISO 8601 (inclusive)',
    example: '2026-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  fechaDesde?: string;

  @ApiPropertyOptional({
    description: 'Fecha/hora final ISO 8601 (inclusive)',
    example: '2026-12-31T23:59:59.999Z',
  })
  @IsOptional()
  @IsDateString()
  fechaHasta?: string;
}
