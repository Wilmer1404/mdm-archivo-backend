import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class UsuarioDepartamentoInputDto {
  @ApiProperty({
    description: 'ID del departamento municipal',
    example: 7,
  })
  @IsInt()
  @Min(1)
  departamentoId: number;

  @ApiPropertyOptional({
    description: 'Indica si el usuario es jefe de área en este departamento',
    example: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  esJefeArea?: boolean = false;
}

export class CreateUsuarioDto {
  @ApiProperty({
    description: 'DNI único del trabajador municipal (8 dígitos numéricos)',
    example: '45678912',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener exactamente 8 dígitos numéricos' })
  dni: string;

  @ApiProperty({
    description: 'Nombres del usuario',
    example: 'María Elena',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 120)
  nombres: string;

  @ApiProperty({
    description: 'Apellidos del usuario',
    example: 'Quispe Mendoza',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 120)
  apellidos: string;

  @ApiProperty({
    description: 'Correo electrónico institucional único',
    example: 'mquispe@munimarcona.gob.pe',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Debe proporcionar un correo electrónico válido' })
  @MaxLength(150)
  correo: string;

  @ApiProperty({
    description: 'Contraseña inicial (mínimo 8 caracteres)',
    example: 'Marcona2026!',
  })
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(128)
  password: string;

  @ApiProperty({
    description: 'ID del rol asignado',
    example: 5,
  })
  @IsInt()
  @Min(1)
  rolId: number;

  @ApiPropertyOptional({
    description: 'Cargo institucional del trabajador',
    example: 'Especialista en Archivo Digital',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(120)
  cargo?: string;

  @ApiPropertyOptional({
    description: 'Estado inicial de la cuenta',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  activo?: boolean = true;

  @ApiProperty({
    description: 'Departamentos asignados al usuario',
    type: [UsuarioDepartamentoInputDto],
    example: [
      { departamentoId: 7, esJefeArea: false },
      { departamentoId: 8, esJefeArea: true },
    ],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UsuarioDepartamentoInputDto)
  departamentos: UsuarioDepartamentoInputDto[];
}
