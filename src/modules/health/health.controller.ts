import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Public } from '../../common/decorators/public.decorator';
import { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

interface HealthStatusPayload {
  status: 'ok';
  service: string;
  environment: string;
  uptimeSeconds: number;
  database: {
    status: 'up';
    latencyMs: number;
  };
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Verificar estado de salud del servicio y conexión a PostgreSQL',
  })
  @ApiResponse({
    status: 200,
    description: 'Servicio operativo y base de datos PostgreSQL conectada.',
  })
  @ApiResponse({
    status: 503,
    description: 'Servicio degradado: sin conexión a PostgreSQL.',
  })
  async check(): Promise<HealthStatusPayload> {
    try {
      const latencyMs = await this.prismaService.checkConnection();

      return {
        status: 'ok',
        service: this.configService.get('APP_NAME', { infer: true }),
        environment: this.configService.get('NODE_ENV', { infer: true }),
        uptimeSeconds: Math.floor(process.uptime()),
        database: {
          status: 'up',
          latencyMs,
        },
      };
    } catch {
      throw new ServiceUnavailableException(
        'No se pudo verificar la conexión con la base de datos PostgreSQL',
      );
    }
  }
}
