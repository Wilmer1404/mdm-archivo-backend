import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { extractRequestMeta } from '../../common/interfaces/request-meta.interface';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LogoutDto } from './dto/logout.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import {
  AuthTokensResponse,
  AuthUsuarioPerfilResponse,
  SesionActivaResponse,
} from './mappers/auth.mapper';

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Iniciar sesión con DNI y contraseña (emite JWT Access + Refresh Token)',
  })
  @ApiResponse({ status: 200, description: 'Autenticación exitosa.' })
  @ApiResponse({ status: 401, description: 'Credenciales inválidas o usuario inactivo.' })
  @ApiResponse({ status: 429, description: 'Demasiados intentos de inicio de sesión.' })
  async login(@Body() dto: LoginDto, @Req() request: Request): Promise<AuthTokensResponse> {
    return this.authService.login(dto, extractRequestMeta(request));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Rotar par de tokens mediante Refresh Token (con detección de reuso)',
  })
  @ApiResponse({ status: 200, description: 'Tokens rotados correctamente.' })
  @ApiResponse({
    status: 401,
    description: 'Token inválido, expirado o reutilizado (revoca todas las sesiones).',
  })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() request: Request,
  ): Promise<AuthTokensResponse> {
    return this.authService.refresh(dto, extractRequestMeta(request));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cerrar sesión del usuario autenticado (revoca refresh token si se provee)',
  })
  @ApiResponse({ status: 200, description: 'Sesión cerrada correctamente.' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LogoutDto,
    @Req() request: Request,
  ): Promise<{ mensaje: string; sesionRevocada: boolean }> {
    return this.authService.logout(user, dto, extractRequestMeta(request));
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Obtener perfil actualizado del usuario autenticado con rol, permisos y áreas',
  })
  @ApiResponse({ status: 200, description: 'Perfil del usuario autenticado.' })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<AuthUsuarioPerfilResponse> {
    return this.authService.getMe(user.id);
  }

  @Get('sesiones')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Listar sesiones activas del usuario autenticado',
  })
  @ApiResponse({ status: 200, description: 'Lista de sesiones activas sin hashes de tokens.' })
  async listarSesiones(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<SesionActivaResponse[]> {
    return this.authService.listarSesionesActivas(user.id);
  }

  @Delete('sesiones/:id')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Revocar una sesión específica perteneciente al usuario autenticado',
  })
  @ApiResponse({ status: 200, description: 'Sesión revocada correctamente.' })
  @ApiResponse({ status: 404, description: 'Sesión no encontrada para el usuario.' })
  async revocarSesion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
  ): Promise<{ id: string; revocado: boolean }> {
    return this.authService.revocarSesionPropia(user, id, extractRequestMeta(request));
  }
}
