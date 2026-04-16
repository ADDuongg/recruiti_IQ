import { Injectable } from '@nestjs/common';
import {
  OrganizationsRepository,
  type MembershipLean,
  type OrganizationLean,
} from './organizations.repository';
import type { OrganizationMemberStatus } from './entities/organization-member.entity';

@Injectable()
export class OrganizationsService {
  constructor(private readonly repo: OrganizationsRepository) {}

  /**
   * Đăng ký: tạo org + membership cho user mới.
   */
  async createWorkspaceForNewUser(args: {
    userId: string;
    userName: string;
    userRole: string;
    workspaceName?: string;
  }): Promise<{ organization: OrganizationLean }> {
    const name =
      args.workspaceName?.trim() || `${args.userName.trim()}'s workspace`;
    const organization = await this.repo.createOrganization(name);
    await this.repo.createMembership({
      userId: args.userId,
      organizationId: organization.id,
      role: args.userRole,
    });
    return { organization };
  }

  /**
   * User cũ chưa có membership: tạo workspace mặc định (migration / lần đăng nhập đầu).
   */
  async ensurePrimaryOrganizationId(
    userId: string,
    userName: string,
    userRole: string,
  ): Promise<string> {
    const existing = await this.repo.findFirstOrganizationIdForUser(userId);
    if (existing) return existing;
    const { organization } = await this.createWorkspaceForNewUser({
      userId,
      userName,
      userRole,
      workspaceName: `${userName.trim()}'s workspace`,
    });
    return organization.id;
  }

  async getOrganizationOrNull(id: string): Promise<OrganizationLean | null> {
    return this.repo.findById(id);
  }

  async listMemberships(userId: string): Promise<MembershipLean[]> {
    return this.repo.findMembershipsByUserId(userId);
  }

  async getMembershipOrNull(args: {
    userId: string;
    organizationId: string;
  }): Promise<MembershipLean | null> {
    return this.repo.findMembershipByUserAndOrganization(args);
  }

  async updateMembershipRole(args: {
    membershipId: string;
    roleId: string;
  }): Promise<void> {
    await this.repo.updateMembershipRole(args);
  }

  async updateMembershipStatus(args: {
    membershipId: string;
    status: OrganizationMemberStatus;
  }): Promise<void> {
    await this.repo.updateMembershipStatus(args);
  }

  async assertUserBelongsToOrganization(
    userId: string,
    organizationId: string,
  ): Promise<boolean> {
    const memberships = await this.repo.findMembershipsByUserId(userId);
    return memberships.some((m) => m.organizationId === organizationId);
  }

  /** Cho JWT refresh khi token cũ thiếu org (tạm thời). */
  async resolveOrganizationIdForUser(userId: string): Promise<string | null> {
    return this.repo.findFirstOrganizationIdForUser(userId);
  }
}
