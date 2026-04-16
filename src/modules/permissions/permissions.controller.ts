import { Controller, Get, UseGuards } from '@nestjs/common';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type JwtPayload from '../auth/jwt-payload.type';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { RbacService } from '../rbac/rbac.service';
import { PermissionsService } from './permissions.service';

@Controller('permissions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PermissionsController {
  constructor(
    private readonly permissionsService: PermissionsService,
    private readonly rbacService: RbacService,
  ) {}

  @Get()
  @Permissions('role.view')
  async list() {
    const modules = await this.permissionsService.listGrouped();
    return { modules };
  }

  @Get('me')
  async me(@CurrentUser() user: JwtPayload) {
    const effective = await this.rbacService.getEffectivePermissions({
      membershipId: user.membershipId,
      companyId: user.companyId,
    });
    return {
      companyId: user.companyId,
      roleSlug: user.roleSlug,
      permissions: effective?.permissions ?? [],
    };
  }
}
