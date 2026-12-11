import { createHash, randomUUID } from 'crypto';
import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RequestMeta } from '../../common/interfaces/request-meta.interface';
import { EnvConfig } from '../../config/env.validation';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { AuthRepository } from './auth.repository';
import { LoginDto } from './dto/login.dto';
import { LogoutDto } from './dto/logout.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import {
  AuthMapper,
  AuthTokensResponse,
  AuthUsuarioPerfilResponse,
  SesionActivaResponse,
  UsuarioAuthRecord,
} from './mappers/auth.mapper';
import { AccessTokenPayload } from './strategies/jwt.strategy';

interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
  exp?: number;
}

function parseDurationToSeconds(duration: string, fallbackSeconds: number): number {
  const trimmed = duration.trim();
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.floor(numeric);
  }

  const match = /^(\d+)\s*([smhd])$/i.exec(trimmed);
  if (!match) {
    return fallbackSeconds;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();

  switch (unit) {
    case 's':
      return amount;
    case 'm':
      return amount * 60;
    case 'h':
      return amount * 3600;
    case 'd':
      return amount * 86400;
    default:
      return fallbackSeconds;
  }
}

function hashTokenSha256(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiresInSeconds: number;
  private readonly refreshExpiresInSeconds: number;

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly auditoriaService: AuditoriaService,
  ) {
    this.accessSecret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    this.refreshSecret = this.configService.get('JWT_REFRESH_SECRET', { infer: true });
    this.accessExpiresInSeconds = parseDurationToSeconds(
      this.configService.get('JWT_ACCESS_EXPIRES_IN', { infer: true }),
      900,
    );
    this.refreshExpiresInSeconds = parseDurationToSeconds(
      this.configService.get('JWT_REFRESH_EXPIRES_IN', { infer: true }),
      604800,
    );
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthTokensResponse> {
    const usuario = await this.authRepository.findUsuarioByDni(dto.dni);

    if (!usuario || !usuario.activo || usuario.deletedAt !== null || !usuario.rol.activo) {
      await this.auditoriaService.registrar({
        usuarioId: usuario?.id ?? null,
        accion: 'LOGIN_FALLIDO',
        entidadTipo: 'Usuario',
        entidadId: usuario?.id ?? dto.dni,
        detalleJson: {
          dni: dto.dni,
          plataforma: dto.plataforma,
          motivo: usuario ? 'USUARIO_INACTIVO_O_ELIMINADO' : 'USUARIO_NO_ENCONTRADO',
        },
        ipOrigen: meta.ipOrigen,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    let passwordMatches = false;
    try {
      passwordMatches = await argon2.verify(usuario.passwordHash, dto.password);
    } catch {
      passwordMatches = false;
    }

    if (!passwordMatches) {
      await this.auditoriaService.registrar({
        usuarioId: usuario.id,
        accion: 'LOGIN_FALLIDO',
        entidadTipo: 'Usuario',
        entidadId: usuario.id,
        detalleJson: {
          dni: dto.dni,
          plataforma: dto.plataforma,
          motivo: 'PASSWORD_INCORRECTO',
        },
        ipOrigen: meta.ipOrigen,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const ultimoAcceso = await this.authRepository.updateUltimoAcceso(usuario.id);
    const usuarioActualizado: UsuarioAuthRecord = {
      ...usuario,
      ultimoAcceso,
    };

    const { accessToken, refreshToken, refreshTokenHash, expiraEn } =
      await this.generateTokenPair(usuarioActualizado);

    const sesion = await this.authRepository.createSesion({
      usuarioId: usuario.id,
      refreshTokenHash,
      plataforma: dto.plataforma,
      dispositivoInfo: dto.dispositivoInfo ?? null,
      ipOrigen: meta.ipOrigen,
      expiraEn,
    });

    await this.auditoriaService.registrar({
      usuarioId: usuario.id,
      departamentoId: usuario.departamentos[0]?.departamentoId ?? null,
      accion: 'LOGIN',
      entidadTipo: 'SesionToken',
      entidadId: sesion.id,
      detalleJson: {
        plataforma: dto.plataforma,
        dispositivoInfo: dto.dispositivoInfo ?? null,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessExpiresInSeconds,
      usuario: AuthMapper.toPerfilResponse(usuarioActualizado),
    };
  }

  async refresh(dto: RefreshTokenDto, meta: RequestMeta): Promise<AuthTokensResponse> {
    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(dto.refreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    const tokenHash = hashTokenSha256(dto.refreshToken);
    const sesion = await this.authRepository.findSesionByHash(tokenHash);

    if (!sesion || sesion.usuarioId !== payload.sub) {
      throw new UnauthorizedException('Sesión no encontrada o inválida');
    }

    if (sesion.revocado) {
      await this.handleRefreshTokenReuse(sesion.usuarioId, sesion.id, sesion.plataforma, meta);
    }

    if (sesion.expiraEn.getTime() <= Date.now()) {
      await this.authRepository.revokeSesionById(sesion.id);
      throw new UnauthorizedException('La sesión ha expirado, inicie sesión nuevamente');
    }

    const usuario = await this.authRepository.findUsuarioById(sesion.usuarioId);
    if (!usuario || !usuario.activo || usuario.deletedAt !== null || !usuario.rol.activo) {
      await this.authRepository.revokeAllSesionesByUsuario(sesion.usuarioId);
      throw new UnauthorizedException('Usuario inactivo o sin acceso');
    }

    const { accessToken, refreshToken, refreshTokenHash, expiraEn } =
      await this.generateTokenPair(usuario);

    const rotation = await this.authRepository.rotateSesion(sesion.id, {
      usuarioId: usuario.id,
      refreshTokenHash,
      plataforma: sesion.plataforma,
      dispositivoInfo: sesion.dispositivoInfo,
      ipOrigen: meta.ipOrigen ?? sesion.ipOrigen,
      expiraEn,
    });

    if (!rotation.rotated) {
      await this.handleRefreshTokenReuse(sesion.usuarioId, sesion.id, sesion.plataforma, meta);
    }

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessExpiresInSeconds,
      usuario: AuthMapper.toPerfilResponse(usuario),
    };
  }

  async logout(
    user: AuthenticatedUser,
    dto: LogoutDto,
    meta: RequestMeta,
  ): Promise<{ mensaje: string; sesionRevocada: boolean }> {
    let sesionRevocada = false;

    if (dto.refreshToken) {
      const tokenHash = hashTokenSha256(dto.refreshToken);
      const revokedCount = await this.authRepository.revokeSesionByHashAndUsuario(
        tokenHash,
        user.id,
      );
      sesionRevocada = revokedCount > 0;
    }

    await this.auditoriaService.registrar({
      usuarioId: user.id,
      departamentoId: user.departamentos[0]?.id ?? null,
      accion: 'LOGOUT',
      entidadTipo: 'Usuario',
      entidadId: user.id,
      detalleJson: {
        sesionEspecificaRevocada: sesionRevocada,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      mensaje: 'Sesión cerrada correctamente',
      sesionRevocada,
    };
  }

  async getMe(userId: string): Promise<AuthUsuarioPerfilResponse> {
    const usuario = await this.authRepository.findUsuarioById(userId);
    if (!usuario || !usuario.activo || usuario.deletedAt !== null) {
      throw new UnauthorizedException('Usuario no disponible');
    }

    return AuthMapper.toPerfilResponse(usuario);
  }

  async listarSesionesActivas(userId: string): Promise<SesionActivaResponse[]> {
    const sesiones = await this.authRepository.findSesionesActivas(userId);
    return sesiones.map((sesion) => AuthMapper.toSesionResponse(sesion));
  }

  async revocarSesionPropia(
    user: AuthenticatedUser,
    sesionId: string,
    meta: RequestMeta,
  ): Promise<{ id: string; revocado: boolean }> {
    const sesion = await this.authRepository.findSesionByIdAndUsuario(sesionId, user.id);

    if (!sesion) {
      throw new NotFoundException('Sesión no encontrada para el usuario autenticado');
    }

    if (!sesion.revocado) {
      await this.authRepository.revokeSesionById(sesion.id);
    }

    await this.auditoriaService.registrar({
      usuarioId: user.id,
      departamentoId: user.departamentos[0]?.id ?? null,
      accion: 'REVOCAR_SESION',
      entidadTipo: 'SesionToken',
      entidadId: sesion.id,
      detalleJson: {
        plataforma: sesion.plataforma,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    return {
      id: sesion.id,
      revocado: true,
    };
  }

  private async handleRefreshTokenReuse(
    usuarioId: string,
    sesionId: string,
    plataforma: string,
    meta: RequestMeta,
  ): Promise<never> {
    const revocadas = await this.authRepository.revokeAllSesionesByUsuario(usuarioId);

    await this.auditoriaService.registrar({
      usuarioId,
      accion: 'REFRESH_TOKEN_REUSO',
      entidadTipo: 'SesionToken',
      entidadId: sesionId,
      detalleJson: {
        alerta: 'Posible robo de token: se revocaron todas las sesiones activas',
        plataforma,
        sesionesRevocadas: revocadas,
      },
      ipOrigen: meta.ipOrigen,
      userAgent: meta.userAgent,
    });

    throw new UnauthorizedException(
      'Se detectó reuso de refresh token. Todas las sesiones fueron revocadas por seguridad.',
    );
  }

  private async generateTokenPair(usuario: UsuarioAuthRecord): Promise<{
    accessToken: string;
    refreshToken: string;
    refreshTokenHash: string;
    expiraEn: Date;
  }> {
    const accessPayload: AccessTokenPayload = {
      sub: usuario.id,
      dni: usuario.dni,
      rol: usuario.rol.codigo,
      type: 'access',
    };

    const refreshPayload: RefreshTokenPayload = {
      sub: usuario.id,
      jti: randomUUID(),
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.accessSecret,
        expiresIn: this.accessExpiresInSeconds,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.refreshSecret,
        expiresIn: this.refreshExpiresInSeconds,
      }),
    ]);

    const expiraEn = new Date(Date.now() + this.refreshExpiresInSeconds * 1000);

    return {
      accessToken,
      refreshToken,
      refreshTokenHash: hashTokenSha256(refreshToken),
      expiraEn,
    };
  }
}
