import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'requiredPermissions';

export const RequirePermissions = (
  ...permisos: string[]
): MethodDecorator & ClassDecorator => SetMetadata(PERMISSIONS_KEY, permisos);
