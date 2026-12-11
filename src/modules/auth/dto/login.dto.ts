import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PlataformaToken } from '@prisma/client';
import { IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    description: 'DNI del usuario (exactamente 8 dígitos numéricos)',
    example: '00000001',
  })
  @IsString()
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener exactamente 8 dígitos numéricos' })
  dni: string;

  @ApiProperty({
    description: 'Contraseña del usuario',
    example: 'AdminMarcona2026!',
  })
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password: string;

  @ApiProperty({
    description: 'Plataforma cliente desde donde inicia sesión',
    enum: PlataformaToken,
    example: PlataformaToken.WEB,
  })
  @IsEnum(PlataformaToken)
  plataforma: PlataformaToken;

  @ApiPropertyOptional({
    description: 'Información del navegador o dispositivo móvil',
    example: 'Chrome 131 / Ubuntu 24.04',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  dispositivoInfo?: string;
}
