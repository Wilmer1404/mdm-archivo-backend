import { ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoColaIndexacion } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class QueryColaOcrDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filtrar por estado del trabajo en cola',
    enum: EstadoColaIndexacion,
    example: EstadoColaIndexacion.COMPLETADO,
  })
  @IsOptional()
  @IsEnum(EstadoColaIndexacion)
  estado?: EstadoColaIndexacion;

  @ApiPropertyOptional({ description: 'Filtrar por UUID del documento' })
  @IsOptional()
  @IsUUID()
  documentoId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID del expediente' })
  @IsOptional()
  @IsUUID()
  expedienteId?: string;

  @ApiPropertyOptional({
    description: 'Buscar por título, nombre original, código de expediente o mensaje de error',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}
