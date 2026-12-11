import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length, Matches } from 'class-validator';

export class QueryTiposDocumentoDto {
  @ApiPropertyOptional({
    description: 'Filtrar por estado activo',
    example: true,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  activo?: boolean;
}

export class CreateTipoDocumentoDto {
  @ApiProperty({
    description: 'Código corto único (normalizado en mayúsculas)',
    example: 'DEC',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(2, 20)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'El código solo puede contener letras mayúsculas, números, guiones y guiones bajos',
  })
  codigo: string;

  @ApiProperty({
    description: 'Nombre del tipo de documento',
    example: 'Decreto de Alcaldía',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 120)
  nombre: string;

  @ApiPropertyOptional({
    description: 'Indica si los documentos de este tipo requieren extracción OCR',
    default: true,
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  requiereOcr?: boolean = true;

  @ApiPropertyOptional({
    description: 'Estado activo',
    default: true,
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  activo?: boolean = true;
}

export class UpdateTipoDocumentoDto {
  @ApiPropertyOptional({ example: 'DEC' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(2, 20)
  @Matches(/^[A-Z0-9_-]+$/)
  codigo?: string;

  @ApiPropertyOptional({ example: 'Decreto de Alcaldía' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 120)
  nombre?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  requiereOcr?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateEtiquetaDto {
  @ApiProperty({
    description: 'Nombre único de la etiqueta',
    example: 'Licencia de Edificación',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 80)
  nombre: string;

  @ApiPropertyOptional({
    description: 'Color hexadecimal en formato #RRGGBB',
    default: '#1E3A8A',
    example: '#0F766E',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^#[0-9A-F]{6}$/, {
    message: 'colorHex debe tener el formato hexadecimal #RRGGBB',
  })
  colorHex?: string = '#1E3A8A';
}
