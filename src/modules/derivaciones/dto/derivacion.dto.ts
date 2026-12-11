import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoDerivacion, TipoVinculoDepartamento } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export type TipoVinculoDerivacion = Exclude<
  TipoVinculoDepartamento,
  typeof TipoVinculoDepartamento.PROPIETARIO
>;

export const TIPOS_VINCULO_DERIVACION: readonly TipoVinculoDerivacion[] = [
  TipoVinculoDepartamento.ASIGNADO,
  TipoVinculoDepartamento.COPIA,
  TipoVinculoDepartamento.CONSULTA,
];

export type BandejaDerivaciones = 'recibidos' | 'enviados' | 'todos';

export class DerivarExpedienteDto {
  @ApiProperty({ description: 'ID del departamento que deriva', example: 4 })
  @IsInt()
  @Min(1)
  departamentoOrigenId: number;

  @ApiProperty({ description: 'ID del departamento destinatario', example: 5 })
  @IsInt()
  @Min(1)
  departamentoDestinoId: number;

  @ApiProperty({
    description: 'Tipo de vínculo asignado al departamento destino',
    enum: TIPOS_VINCULO_DERIVACION,
    example: TipoVinculoDepartamento.ASIGNADO,
  })
  @IsIn(TIPOS_VINCULO_DERIVACION)
  tipoVinculo: TipoVinculoDerivacion;

  @ApiPropertyOptional({
    description: 'Indica si el departamento destino podrá editar el expediente',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  puedeEditar?: boolean;

  @ApiPropertyOptional({
    description: 'Proveído u observación de la derivación',
    example: 'Se deriva para opinión técnica e informe presupuestal.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(2000)
  observacion?: string;
}

export class QueryDerivacionesDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Bandeja de consulta',
    enum: ['recibidos', 'enviados', 'todos'],
    default: 'todos',
    example: 'recibidos',
  })
  @IsOptional()
  @IsIn(['recibidos', 'enviados', 'todos'])
  bandeja: BandejaDerivaciones = 'todos';

  @ApiPropertyOptional({ enum: EstadoDerivacion, example: EstadoDerivacion.ENVIADO })
  @IsOptional()
  @IsEnum(EstadoDerivacion)
  estado?: EstadoDerivacion;

  @ApiPropertyOptional({ description: 'Filtrar por ID de departamento' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departamentoId?: number;

  @ApiPropertyOptional({ description: 'Filtrar por UUID del expediente' })
  @IsOptional()
  @IsUUID()
  expedienteId?: string;

  @ApiPropertyOptional({ description: 'Buscar por código/asunto de expediente u observación' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}

export class RechazarDerivacionDto {
  @ApiProperty({
    description: 'Motivo obligatorio del rechazo de la derivación',
    example: 'Falta adjuntar informe técnico de inspección previa.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 2000)
  observacion: string;
}
