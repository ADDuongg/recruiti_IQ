import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type JwtPayload from '../../auth/jwt-payload.type';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { RbacService } from '../rbac.service';

type AuditContextRequest = {
  method?: string;
  path?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  user?: JwtPayload;
};

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<AuditContextRequest>();
    const user = req.user;
    if (!user?.sub || !user.companyId || !user.membershipId) {
      throw new ForbiddenException();
    }

    const effective = await this.rbac.getEffectivePermissions({
      membershipId: user.membershipId,
      companyId: user.companyId,
    });
    if (!effective) {
      throw new ForbiddenException();
    }

    const missing = required.filter((p) => !effective.permissions.includes(p));
    if (missing.length === 0) return true;

    await this.rbac.logAccessDenied({
      user,
      requiredPermissions: required,
      missingPermissions: missing,
      requestContext: {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    });

    throw new ForbiddenException();
  }
}
