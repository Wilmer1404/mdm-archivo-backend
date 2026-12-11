import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsInt, Min } from 'class-validator';

export class UpdateRolePermisosDto {
  @ApiProperty({
    description: 'Lista completa de IDs de permisos que tendrá asignados el rol',
    example: [1, 2, 5, 6, 10],
    type: [Number],
  })
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  permisoIds: number[];
}
