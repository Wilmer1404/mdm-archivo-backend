import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { EnvConfig } from '../../../config/env.validation';
import { AuthRepository } from '../auth.repository';
import { AuthMapper } from '../mappers/auth.mapper';

export interface AccessTokenPayload {
  sub: string;
  dni: string;
  rol: string;
  type: 'access';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService<EnvConfig, true>,
    private readonly authRepository: AuthRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_ACCESS_SECRET', { infer: true }),
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException('Token de acceso inválido');
    }

    const usuario = await this.authRepository.findUsuarioById(payload.sub);

    if (!usuario || !usuario.activo || usuario.deletedAt !== null || !usuario.rol.activo) {
      throw new UnauthorizedException('Usuario inactivo o no autorizado');
    }

    return AuthMapper.toAuthenticatedUser(usuario);
  }
}
