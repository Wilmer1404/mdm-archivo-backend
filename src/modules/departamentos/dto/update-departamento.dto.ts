import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateDepartamentoDto {
  @ApiPropertyOptional({
    description: 'Sigla única del departamento (se normaliza a mayúsculas)',
    example: 'SGOP',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(2, 20)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'La sigla solo puede contener letras mayúsculas, números, guiones y guiones bajos',
  })
  sigla?: string;

  @ApiPropertyOptional({
    description: 'Nombre oficial del departamento',
    example: 'Subgerencia de Obras Públicas y Proyectos',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 150)
  nombre?: string;

  @ApiPropertyOptional({
    description: 'ID del departamento padre (enviar null para convertirlo en nodo raíz)',
    example: 2,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_obj: UpdateDepartamentoDto, value: unknown) => value !== null)
  @IsInt()
  @Min(1)
  padreId?: number | null;

  @ApiPropertyOptional({
    description: 'Descripción funcional del área',
    example: 'Unidad orgánica responsable de obras de infraestructura local.',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_obj: UpdateDepartamentoDto, value: unknown) => value !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(1000)
  descripcion?: string | null;

  @ApiPropertyOptional({
    description: 'Estado activo del departamento',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
