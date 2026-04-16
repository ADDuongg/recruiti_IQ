import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Role } from './entities/role.entity';
import { RolePermission } from '../rbac/entities/role-permission.entity';
import { Permission } from '../permissions/entities/permission.entity';

export type RoleListItem = Pick<
  Role,
  | 'id'
  | 'name'
  | 'slug'
  | 'description'
  | 'isSystem'
  | 'createdAt'
  | 'updatedAt'
>;

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roles: Repository<Role>,
    @InjectRepository(RolePermission)
    private readonly rolePermissions: Repository<RolePermission>,
    @InjectRepository(Permission)
    private readonly permissions: Repository<Permission>,
  ) {}

  async list(): Promise<RoleListItem[]> {
    return this.roles.find({ order: { isSystem: 'DESC', name: 'ASC' } });
  }

  async getByIdWithPermissions(roleId: string): Promise<{
    role: RoleListItem;
    permissions: { id: string; code: string; name: string; module: string }[];
  } | null> {
    const role = await this.roles.findOne({ where: { id: roleId } });
    if (!role) return null;

    const permRows = await this.permissions
      .createQueryBuilder('p')
      .innerJoin(RolePermission, 'rp', 'rp."permissionId" = p.id')
      .where('rp."roleId" = :roleId', { roleId })
      .select([
        'p.id AS id',
        'p.code AS code',
        'p.name AS name',
        'p.module AS module',
      ])
      .orderBy('p.module', 'ASC')
      .addOrderBy('p.code', 'ASC')
      .getRawMany<{ id: string; code: string; name: string; module: string }>();

    return { role, permissions: permRows };
  }

  async updateRolePermissions(args: {
    roleId: string;
    permissionCodes: string[];
  }): Promise<{ id: string; slug: string; permissions: string[] } | null> {
    const dedupedCodes = [...new Set(args.permissionCodes)];

    return this.roles.manager.transaction(async (em) => {
      const roleRepo = em.getRepository(Role);
      const rolePermissionRepo = em.getRepository(RolePermission);
      const permissionRepo = em.getRepository(Permission);

      const role = await roleRepo.findOne({ where: { id: args.roleId } });
      if (!role) return null;

      const existingPermissions =
        dedupedCodes.length > 0
          ? await permissionRepo.find({
              where: dedupedCodes.map((code) => ({ code })),
              select: { id: true, code: true },
            })
          : [];

      if (dedupedCodes.length > 0) {
        if (existingPermissions.length !== dedupedCodes.length) {
          const existingSet = new Set(existingPermissions.map((p) => p.code));
          const missing = dedupedCodes.filter((c) => !existingSet.has(c));
          throw new BadRequestException({
            message: 'Invalid permissions',
            missingPermissions: missing,
          });
        }
      }

      await rolePermissionRepo.delete({ roleId: role.id });

      if (dedupedCodes.length > 0) {
        await rolePermissionRepo.insert(
          existingPermissions.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
        );
      }

      return { id: role.id, slug: role.slug, permissions: dedupedCodes };
    });
  }
}
