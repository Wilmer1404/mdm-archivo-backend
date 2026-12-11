import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoDocumentoIdentidad, TipoPersona } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class QueryAdministradosDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Buscar por número de documento o nombre/razón social',
    example: 'Shougang',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filtrar por tipo de persona',
    enum: TipoPersona,
    example: TipoPersona.JURIDICA,
  })
  @IsOptional()
  @IsEnum(TipoPersona)
  tipoPersona?: TipoPersona;
}

export class CreateAdministradoDto {
  @ApiProperty({
    description: 'Tipo de persona del administrado',
    enum: TipoPersona,
    example: TipoPersona.JURIDICA,
  })
  @IsEnum(TipoPersona)
  tipoPersona: TipoPersona;

  @ApiProperty({
    description: 'Tipo de documento de identidad',
    enum: TipoDocumentoIdentidad,
    example: TipoDocumentoIdentidad.RUC,
  })
  @IsEnum(TipoDocumentoIdentidad)
  tipoDocumento: TipoDocumentoIdentidad;

  @ApiProperty({
    description: 'Número de documento único por tipo',
    example: '20100142989',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(6, 20)
  numeroDocumento: string;

  @ApiProperty({
    description: 'Nombre completo o razón social del administrado',
    example: 'Constructora Bahía de Marcona S.A.C.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 250)
  nombreRazonSocial: string;

  @ApiPropertyOptional({
    description: 'Teléfono de contacto',
    example: '956123456',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(30)
  telefono?: string;

  @ApiPropertyOptional({
    description: 'Correo electrónico de contacto',
    example: 'contacto@bahiamarcona.pe',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(150)
  correo?: string;

  @ApiPropertyOptional({
    description: 'Dirección fiscal o domicilio',
    example: 'Av. Andrés Avelino Cáceres Mz. B Lt. 12, Marcona',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(300)
  direccion?: string;
}

export class UpdateAdministradoDto {
  @ApiPropertyOptional({ enum: TipoPersona })
  @IsOptional()
  @IsEnum(TipoPersona)
  tipoPersona?: TipoPersona;

  @ApiPropertyOptional({ enum: TipoDocumentoIdentidad })
  @IsOptional()
  @IsEnum(TipoDocumentoIdentidad)
  tipoDocumento?: TipoDocumentoIdentidad;

  @ApiPropertyOptional({ example: '20100142989' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(6, 20)
  numeroDocumento?: string;

  @ApiPropertyOptional({ example: 'Constructora Bahía de Marcona S.A.C.' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 250)
  nombreRazonSocial?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_o: UpdateAdministradoDto, v: unknown) => v !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(30)
  telefono?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_o: UpdateAdministradoDto, v: unknown) => v !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(150)
  correo?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_o: UpdateAdministradoDto, v: unknown) => v !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(300)
  direccion?: string | null;
}
