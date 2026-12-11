import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class QueryDepartamentosDto {
  @ApiPropertyOptional({
    description: 'Filtrar por estado activo (true / false)',
    example: true,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) {
      return true;
    }
    if (value === 'false' || value === false) {
      return false;
    }
    return value;
  })
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({
    description: 'Buscar por sigla o nombre del departamento',
    example: 'OTI',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
