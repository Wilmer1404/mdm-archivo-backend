import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { AccessControlModule } from './common/security/access-control.module';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { OcrInfrastructureModule } from './infrastructure/ocr/ocr-infrastructure.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { AuditoriaModule } from './modules/auditoria/auditoria.module';
import { AuthModule } from './modules/auth/auth.module';
import { BusquedaModule } from './modules/busqueda/busqueda.module';
import { CatalogosModule } from './modules/catalogos/catalogos.module';
import { DepartamentosModule } from './modules/departamentos/departamentos.module';
import { DerivacionesModule } from './modules/derivaciones/derivaciones.module';
import { DocumentosModule } from './modules/documentos/documentos.module';
import { ExpedientesModule } from './modules/expedientes/expedientes.module';
import { HealthModule } from './modules/health/health.module';
import { LotesModule } from './modules/lotes/lotes.module';
import { OcrModule } from './modules/ocr/ocr.module';
import { RolesModule } from './modules/roles/roles.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    StorageModule,
    OcrInfrastructureModule,
    AccessControlModule,
    AuditoriaModule,
    HealthModule,
    AuthModule,
    RolesModule,
    DepartamentosModule,
    UsuariosModule,
    CatalogosModule,
    LotesModule,
    ExpedientesModule,
    DerivacionesModule,
    DocumentosModule,
    OcrModule,
    BusquedaModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
})
export class AppModule {}
