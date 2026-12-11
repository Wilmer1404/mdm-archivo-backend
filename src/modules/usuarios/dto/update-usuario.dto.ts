import { ApiPropertyOptional } from '@nestjs/swagger';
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { UsuarioDepartamentoInputDto } from './create-usuario.dto';

export class UpdateUsuarioDto {
  @ApiPropertyOptional({
    description: 'DNI único del trabajador (8 dígitos numéricos)',
    example: '45678912',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener exactamente 8 dígitos numéricos' })
  dni?: string;

  @ApiPropertyOptional({
    description: 'Nombres del usuario',
    example: 'María Elena',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 120)
  nombres?: string;

  @ApiPropertyOptional({
    description: 'Apellidos del usuario',
    example: 'Quispe Mendoza',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 120)
  apellidos?: string;

  @ApiPropertyOptional({
    description: 'Correo electrónico institucional único',
    example: 'mquispe@munimarcona.gob.pe',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Debe proporcionar un correo electrónico válido' })
  @MaxLength(150)
  correo?: string;

  @ApiPropertyOptional({
    description: 'Nueva contraseña (opcional, mínimo 8 caracteres)',
    example: 'NuevaClave2026!',
  })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(128)
  password?: string;

  @ApiPropertyOptional({
    description: 'Nuevo ID de rol',
    example: 4,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  rolId?: number;

  @ApiPropertyOptional({
    description: 'Cargo institucional',
    example: 'Coordinador de Digitalización',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_obj: UpdateUsuarioDto, value: unknown) => value !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(120)
  cargo?: string | null;

  @ApiPropertyOptional({
    description: 'Estado activo de la cuenta (si pasa a false revoca sesiones activas)',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({
    description: 'Lista completa de departamentos a sincronizar para el usuario',
    type: [UsuarioDepartamentoInputDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UsuarioDepartamentoInputDto)
  departamentos?: UsuarioDepartamentoInputDto[];
}
