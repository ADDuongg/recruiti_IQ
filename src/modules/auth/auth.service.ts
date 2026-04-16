import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import AuditAction from '../../common/enums/audit-action.enum';
import AuditEventType from '../../common/enums/audit-event-type.enum';
import RBACRole from '../../common/enums/rbac-role.enum';
import ResourceType from '../../common/enums/resource-type.enum';
import { EnvService } from '../../config/env/env.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { UsersRepository } from '../users/users.repository';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import type { AuthTokens } from './auth.types';
import type JwtPayload from './jwt-payload.type';

type RegisterResult = AuthTokens & {
  user: unknown;
  organization: { id: string; name: string };
};
type LoginResult = AuthTokens & {
  user: unknown;
  organization: { id: string; name: string };
};

type RequestContext = {
  httpMethod?: string;
  requestPath?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly organizationsService: OrganizationsService,
    private readonly jwtService: JwtService,
    private readonly env: EnvService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async register(
    dto: RegisterDto,
    requestContext?: RequestContext,
  ): Promise<RegisterResult> {
    const existing = await this.usersRepository.findByEmail(dto.email);
    if (existing) {
      throw new AppError({
        key: ERROR_KEYS.conflict,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersRepository.createUser({
      name: dto.name,
      email: dto.email,
      password: passwordHash,
    });

    const { organization } =
      await this.organizationsService.createWorkspaceForNewUser({
        userId: user._id,
        userName: user.name,
        userRole: user.role,
        workspaceName: dto.workspaceName,
      });

    await this.auditLogService.logEvent({
      eventType: AuditEventType.AUTH,
      action: AuditAction.CREATE_USER,
      actorId: user._id,
      actorRole: user.role as RBACRole,
      resourceType: ResourceType.USER,
      resourceId: user._id,
      httpMethod: requestContext?.httpMethod,
      requestPath: requestContext?.requestPath,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      requestId: requestContext?.requestId,
      metadata: { email: user.email },
    });

    const membership = await this.organizationsService.getMembershipOrNull({
      userId: user._id,
      organizationId: organization.id,
    });
    if (!membership) {
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }
    const tokens = await this.generateTokens({
      userId: user._id,
      email: user.email,
      organizationId: organization.id,
      membershipId: membership.id,
      roleSlug: this.mapLegacyRoleToRoleSlug(membership.role),
      legacyRole: membership.role,
    });
    return {
      ...tokens,
      user,
      organization: { id: organization.id, name: organization.name },
    };
  }

  async login(
    dto: LoginDto,
    requestContext?: RequestContext,
  ): Promise<LoginResult> {
    const user = await this.usersRepository.findByEmailForAuth(dto.email);
    if (!user) {
      await this.auditLogService.logEvent({
        eventType: AuditEventType.AUTH,
        action: AuditAction.USER_FAILED_LOGIN,
        actorId: 'anonymous',
        actorRole: RBACRole.VIEWER,
        resourceType: ResourceType.USER,
        httpMethod: requestContext?.httpMethod,
        requestPath: requestContext?.requestPath,
        ipAddress: requestContext?.ipAddress,
        userAgent: requestContext?.userAgent,
        requestId: requestContext?.requestId,
        metadata: { email: dto.email.toLowerCase() },
        reason: 'user_not_found',
      });
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    const ok = await bcrypt.compare(dto.password, user.password);
    if (!ok) {
      await this.auditLogService.logEvent({
        eventType: AuditEventType.AUTH,
        action: AuditAction.USER_FAILED_LOGIN,
        actorId: user._id,
        actorRole: user.role as RBACRole,
        resourceType: ResourceType.USER,
        resourceId: user._id,
        httpMethod: requestContext?.httpMethod,
        requestPath: requestContext?.requestPath,
        ipAddress: requestContext?.ipAddress,
        userAgent: requestContext?.userAgent,
        requestId: requestContext?.requestId,
        metadata: { email: user.email },
        reason: 'invalid_password',
      });
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    const { password, ...safeUser } = user;
    void password;

    const organizationId =
      await this.organizationsService.ensurePrimaryOrganizationId(
        user._id,
        user.name,
        user.role,
      );

    const org =
      await this.organizationsService.getOrganizationOrNull(organizationId);

    const membership = await this.organizationsService.getMembershipOrNull({
      userId: user._id,
      organizationId,
    });
    if (!membership) {
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }
    const tokens = await this.generateTokens({
      userId: user._id,
      email: user.email,
      organizationId,
      membershipId: membership.id,
      roleSlug: this.mapLegacyRoleToRoleSlug(membership.role),
      legacyRole: membership.role,
    });

    await this.auditLogService.logEvent({
      eventType: AuditEventType.AUTH,
      action: AuditAction.USER_LOGIN,
      actorId: user._id,
      actorRole: user.role as RBACRole,
      resourceType: ResourceType.USER,
      resourceId: user._id,
      httpMethod: requestContext?.httpMethod,
      requestPath: requestContext?.requestPath,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      requestId: requestContext?.requestId,
      metadata: { email: user.email },
    });

    return {
      ...tokens,
      user: safeUser,
      organization: org
        ? { id: org.id, name: org.name }
        : { id: organizationId, name: '' },
    };
  }

  async refreshToken(
    refreshToken: string,
    requestContext?: RequestContext,
  ): Promise<Pick<AuthTokens, 'accessToken'>> {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.env.jwtRefreshSecret,
      });
    } catch {
      await this.auditLogService.logEvent({
        eventType: AuditEventType.AUTH,
        action: AuditAction.TOKEN_REFRESH,
        actorId: 'anonymous',
        actorRole: RBACRole.VIEWER,
        resourceType: ResourceType.USER,
        httpMethod: requestContext?.httpMethod,
        requestPath: requestContext?.requestPath,
        ipAddress: requestContext?.ipAddress,
        userAgent: requestContext?.userAgent,
        requestId: requestContext?.requestId,
        reason: 'invalid_refresh_token',
      });
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    const resolvedOrgId =
      payload.organizationId ||
      payload.companyId ||
      (await this.organizationsService.resolveOrganizationIdForUser(
        payload.sub,
      ));
    if (!resolvedOrgId) {
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    const user = await this.usersRepository.findById(payload.sub);
    if (!user) {
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    const membership = await this.organizationsService.getMembershipOrNull({
      userId: user._id,
      organizationId: resolvedOrgId,
    });
    if (!membership) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user._id,
        email: user.email,
        companyId: resolvedOrgId,
        organizationId: resolvedOrgId,
        membershipId: membership.id,
        roleSlug: this.mapLegacyRoleToRoleSlug(membership.role),
        legacyRole: membership.role,
      },
      { secret: this.env.jwtSecret, expiresIn: this.env.jwtExpiresIn },
    );

    await this.auditLogService.logEvent({
      eventType: AuditEventType.AUTH,
      action: AuditAction.TOKEN_REFRESH,
      actorId: payload.sub,
      actorRole: this.mapRoleSlugToAuditRole(payload.roleSlug),
      resourceType: ResourceType.USER,
      resourceId: payload.sub,
      httpMethod: requestContext?.httpMethod,
      requestPath: requestContext?.requestPath,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      requestId: requestContext?.requestId,
    });

    return { accessToken };
  }

  async logout(
    payload: JwtPayload,
    requestContext?: RequestContext,
  ): Promise<{ success: true }> {
    await this.auditLogService.logEvent({
      eventType: AuditEventType.AUTH,
      action: AuditAction.USER_LOGOUT,
      actorId: payload.sub,
      actorRole: this.mapRoleSlugToAuditRole(payload.roleSlug),
      resourceType: ResourceType.USER,
      resourceId: payload.sub,
      httpMethod: requestContext?.httpMethod,
      requestPath: requestContext?.requestPath,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      requestId: requestContext?.requestId,
    });
    return { success: true };
  }

  async getMe(userId: string, organizationId: string) {
    const user = await this.usersRepository.findById(userId);
    if (!user) {
      throw new AppError({
        key: ERROR_KEYS.unauthorized,
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }
    const belongs =
      await this.organizationsService.assertUserBelongsToOrganization(
        userId,
        organizationId,
      );
    if (!belongs) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }
    const organization =
      await this.organizationsService.getOrganizationOrNull(organizationId);
    const memberships = await this.organizationsService.listMemberships(userId);
    return {
      user,
      organization: organization
        ? { id: organization.id, name: organization.name }
        : null,
      currentOrganizationId: organizationId,
      memberships: memberships.map((m) => ({
        organizationId: m.organizationId,
        role: m.role,
      })),
    };
  }

  private async generateTokens(args: {
    userId: string;
    email: string;
    organizationId: string;
    membershipId: string;
    roleSlug: string;
    legacyRole?: string;
  }): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: args.userId,
      email: args.email,
      companyId: args.organizationId,
      organizationId: args.organizationId,
      membershipId: args.membershipId,
      roleSlug: args.roleSlug,
      legacyRole: args.legacyRole,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.env.jwtSecret,
        expiresIn: this.env.jwtExpiresIn,
      }),
      this.jwtService.signAsync(payload, {
        secret: this.env.jwtRefreshSecret,
        expiresIn: this.env.jwtRefreshExpiresIn,
      }),
    ]);

    return { accessToken, refreshToken };
  }

  private mapLegacyRoleToRoleSlug(legacy: string): string {
    switch (legacy) {
      case 'SUPER_ADMIN':
        return 'OWNER';
      case 'HIRING_MANAGER':
        return 'INTERVIEWER';
      default:
        return legacy;
    }
  }

  private mapRoleSlugToAuditRole(roleSlug: string): RBACRole {
    switch (roleSlug) {
      case 'OWNER':
        return RBACRole.SUPER_ADMIN;
      case 'INTERVIEWER':
        return RBACRole.HIRING_MANAGER;
      default:
        return roleSlug as RBACRole;
    }
  }
}
