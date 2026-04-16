import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { EnvService } from '../../config/env/env.service';
import type JwtPayload from './jwt-payload.type';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly env: EnvService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env.jwtSecret,
    });
  }

  validate(payload: JwtPayload): JwtPayload {
    if (
      !payload?.sub ||
      !payload?.email ||
      !payload?.companyId ||
      !payload?.organizationId ||
      !payload?.membershipId ||
      !payload?.roleSlug
    ) {
      throw new UnauthorizedException();
    }
    return payload;
  }
}
