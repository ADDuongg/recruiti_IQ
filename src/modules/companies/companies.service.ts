import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { In } from 'typeorm';
import { OrganizationMember } from '../organizations/entities/organization-member.entity';
import { OrganizationMemberStatus } from '../organizations/entities/organization-member.entity';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/entities/role.entity';
import { RbacService } from '../rbac/rbac.service';

export type CompanyMemberItem = {
  membershipId: string;
  user: { id: string; name: string; email: string; isActive: boolean };
  status: string;
  role: { id: string | null; slug: string | null; name: string | null };
};

@Injectable()
export class CompaniesService {
  constructor(
    @InjectRepository(OrganizationMember)
    private readonly members: Repository<OrganizationMember>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Role)
    private readonly roles: Repository<Role>,
    private readonly rbac: RbacService,
  ) {}

  async listMembers(args: { companyId: string }): Promise<CompanyMemberItem[]> {
    const rows = await this.members.find({
      where: { organizationId: args.companyId },
    });
    const userIds = rows.map((r) => r.userId);
    const users = userIds.length
      ? await this.users.find({ where: { id: In(userIds) } })
      : [];
    const usersById = new Map(users.map((u) => [u.id, u] as const));

    const roleIds = rows
      .map((r) => r.roleId)
      .filter((x): x is string => Boolean(x));
    const roles = roleIds.length
      ? await this.roles.find({ where: { id: In(roleIds) } })
      : [];
    const rolesById = new Map(roles.map((r) => [r.id, r] as const));

    return rows
      .map((m) => {
        const u = usersById.get(m.userId);
        const role = m.roleId ? rolesById.get(m.roleId) : null;
        return {
          membershipId: m.id,
          user: u
            ? { id: u.id, name: u.name, email: u.email, isActive: u.isActive }
            : { id: m.userId, name: '', email: '', isActive: false },
          status: m.status,
          role: role
            ? { id: role.id, slug: role.slug, name: role.name }
            : { id: null, slug: null, name: null },
        };
      })
      .sort((a, b) => a.user.email.localeCompare(b.user.email));
  }

  async assignRole(args: {
    companyId: string;
    userId: string;
    roleId: string;
  }): Promise<void> {
    const membership = await this.members.findOne({
      where: { organizationId: args.companyId, userId: args.userId },
    });
    if (!membership) throw new NotFoundException();

    const role = await this.roles.findOne({ where: { id: args.roleId } });
    if (!role) throw new NotFoundException();

    membership.roleId = role.id;
    await this.members.save(membership);
  }

  async updateMemberStatus(args: {
    companyId: string;
    userId: string;
    status: OrganizationMemberStatus;
  }): Promise<void> {
    const membership = await this.members.findOne({
      where: { organizationId: args.companyId, userId: args.userId },
    });
    if (!membership) throw new NotFoundException();
    membership.status = args.status;
    await this.members.save(membership);
  }

  async getMemberEffectivePermissions(args: {
    companyId: string;
    userId: string;
  }) {
    const membership = await this.members.findOne({
      where: { organizationId: args.companyId, userId: args.userId },
    });
    if (!membership) throw new NotFoundException();

    const effective = await this.rbac.getEffectivePermissions({
      membershipId: membership.id,
      companyId: args.companyId,
    });
    if (!effective) {
      throw new ForbiddenException();
    }
    return effective;
  }
}
