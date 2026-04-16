import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrganizationMember } from './entities/organization-member.entity';
import { OrganizationMemberStatus } from './entities/organization-member.entity';
import { Organization } from './entities/organization.entity';

export type OrganizationLean = {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
};

export type MembershipLean = {
  id: string;
  organizationId: string;
  roleId: string | null;
  role: string;
  status: string;
  createdAt: Date;
};

@Injectable()
export class OrganizationsRepository {
  constructor(
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(OrganizationMember)
    private readonly memberRepo: Repository<OrganizationMember>,
  ) {}

  async createOrganization(name: string): Promise<OrganizationLean> {
    const row = await this.orgRepo.save(
      this.orgRepo.create({ name: name.trim() }),
    );
    return this.toOrgLean(row);
  }

  async findById(id: string): Promise<OrganizationLean | null> {
    const row = await this.orgRepo.findOne({ where: { id } });
    return row ? this.toOrgLean(row) : null;
  }

  async createMembership(args: {
    userId: string;
    organizationId: string;
    role: string;
    roleId?: string | null;
    status?: OrganizationMemberStatus;
  }): Promise<void> {
    await this.memberRepo.save(
      this.memberRepo.create({
        userId: args.userId,
        organizationId: args.organizationId,
        role: args.role,
        roleId: args.roleId ?? null,
        status: args.status ?? OrganizationMemberStatus.ACTIVE,
      }),
    );
  }

  async findMembershipsByUserId(userId: string): Promise<MembershipLean[]> {
    const rows = await this.memberRepo.find({
      where: { userId },
      order: { createdAt: 'ASC' },
    });
    return rows.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      role: r.role,
      roleId: r.roleId ?? null,
      status: r.status,
      createdAt: r.createdAt,
    }));
  }

  async findMembershipByUserAndOrganization(args: {
    userId: string;
    organizationId: string;
  }): Promise<MembershipLean | null> {
    const row = await this.memberRepo.findOne({
      where: { userId: args.userId, organizationId: args.organizationId },
    });
    if (!row) return null;
    return {
      id: row.id,
      organizationId: row.organizationId,
      role: row.role,
      roleId: row.roleId ?? null,
      status: row.status,
      createdAt: row.createdAt,
    };
  }

  async updateMembershipRole(args: {
    membershipId: string;
    roleId: string;
  }): Promise<void> {
    await this.memberRepo.update(
      { id: args.membershipId },
      { roleId: args.roleId },
    );
  }

  async updateMembershipStatus(args: {
    membershipId: string;
    status: OrganizationMemberStatus;
  }): Promise<void> {
    await this.memberRepo.update(
      { id: args.membershipId },
      { status: args.status },
    );
  }

  async findFirstOrganizationIdForUser(userId: string): Promise<string | null> {
    const row = await this.memberRepo.findOne({
      where: { userId },
      order: { createdAt: 'ASC' },
    });
    return row?.organizationId ?? null;
  }

  private toOrgLean(o: Organization): OrganizationLean {
    return {
      id: o.id,
      name: o.name,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    };
  }
}
