import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import AuditAction from '../../common/enums/audit-action.enum';
import AuditEventType from '../../common/enums/audit-event-type.enum';
import ResourceType from '../../common/enums/resource-type.enum';
import { toLegacyRbacRole } from '../../common/utils/legacy-rbac-role.util';
import { AuditLogService } from '../audit-log/audit-log.service';
import type JwtPayload from '../auth/jwt-payload.type';
import { OrganizationMember } from '../organizations/entities/organization-member.entity';
import { OrganizationMemberStatus } from '../organizations/entities/organization-member.entity';
import { Role } from '../roles/entities/role.entity';
import { Permission } from '../permissions/entities/permission.entity';
import { RolePermission } from './entities/role-permission.entity';

export type EffectivePermissionsResult = {
  membershipId: string;
  companyId: string;
  role: { id: string; slug: string; name: string };
  permissions: string[];
};

@Injectable()
export class RbacService {
  constructor(
    private readonly auditLogService: AuditLogService,
    @InjectRepository(OrganizationMember)
    private readonly members: Repository<OrganizationMember>,
    @InjectRepository(Role)
    private readonly roles: Repository<Role>,
    @InjectRepository(RolePermission)
    private readonly rolePermissions: Repository<RolePermission>,
    @InjectRepository(Permission)
    private readonly permissions: Repository<Permission>,
  ) {}

  async logAccessDenied(args: {
    user: JwtPayload;
    requiredPermissions: string[];
    missingPermissions: string[];
    requestContext?: {
      httpMethod?: string;
      requestPath?: string;
      ipAddress?: string;
      userAgent?: string;
      requestId?: string;
    };
  }): Promise<void> {
    await this.auditLogService.logEvent({
      eventType: AuditEventType.ACCESS_DENIED,
      action: AuditAction.RBAC_DENIED,
      actorId: args.user.sub,
      actorRole: toLegacyRbacRole(args.user.legacyRole),
      resourceType: ResourceType.USER,
      resourceId: args.user.sub,
      httpMethod: args.requestContext?.httpMethod,
      requestPath: args.requestContext?.requestPath,
      ipAddress: args.requestContext?.ipAddress,
      userAgent: args.requestContext?.userAgent,
      requestId: args.requestContext?.requestId,
      metadata: {
        requiredPermissions: args.requiredPermissions,
        missingPermissions: args.missingPermissions,
        roleSlug: args.user.roleSlug,
        membershipId: args.user.membershipId,
        companyId: args.user.companyId,
      },
      reason: 'missing_permissions',
    });
  }

  async getEffectivePermissions(args: {
    membershipId: string;
    companyId: string;
  }): Promise<EffectivePermissionsResult | null> {
    const member = await this.members.findOne({
      where: { id: args.membershipId, organizationId: args.companyId },
    });
    if (!member) return null;
    if (member.status !== OrganizationMemberStatus.ACTIVE) return null;

    const roleId =
      member.roleId ??
      (await this.resolveRoleIdFromLegacyRole(member.role ?? 'VIEWER'));
    if (!roleId) return null;

    const role = await this.roles.findOne({ where: { id: roleId } });
    if (!role) return null;

    const permRows = await this.permissions
      .createQueryBuilder('p')
      .innerJoin(RolePermission, 'rp', 'rp."permissionId" = p.id')
      .where('rp."roleId" = :roleId', { roleId })
      .select(['p.code AS code'])
      .getRawMany<{ code: string }>();

    const codes = permRows.map((r) => r.code);
    return {
      membershipId: member.id,
      companyId: member.organizationId,
      role: { id: role.id, slug: role.slug, name: role.name },
      permissions: codes,
    };
  }

  private async resolveRoleIdFromLegacyRole(
    legacyRole: string,
  ): Promise<string | null> {
    const slug = this.mapLegacyRoleToRoleSlug(legacyRole);
    const role = await this.roles.findOne({ where: { slug } });
    return role?.id ?? null;
  }

  private mapLegacyRoleToRoleSlug(legacyRole: string): string {
    switch (legacyRole) {
      case 'SUPER_ADMIN':
        return 'OWNER';
      case 'HIRING_MANAGER':
        return 'INTERVIEWER';
      default:
        return legacyRole;
    }
  }
}
