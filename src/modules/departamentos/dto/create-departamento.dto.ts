import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Matches, MaxLength, Min } from 'class-validator';

export class CreateDepartamentoDto {
  @ApiProperty({
    description: 'Sigla única del departamento (se normaliza a mayúsculas)',
    example: 'SGOP',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(2, 20)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'La sigla solo puede contener letras mayúsculas, números, guiones y guiones bajos',
  })
  sigla: string;

  @ApiProperty({
    description: 'Nombre oficial del departamento o subgerencia',
    example: 'Subgerencia de Obras Públicas',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 150)
  nombre: string;

  @ApiPropertyOptional({
    description: 'ID del departamento padre dentro del organigrama',
    example: 2,
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  padreId?: number | null;

  @ApiPropertyOptional({
    description: 'Descripción funcional del área',
    example: 'Subgerencia adscrita a la Gerencia de Desarrollo Urbano.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(1000)
  descripcion?: string;
}
