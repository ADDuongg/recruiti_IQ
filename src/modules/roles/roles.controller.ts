import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { RolesService } from './roles.service';

@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Permissions('role.view')
  async list() {
    const items = await this.rolesService.list();
    return { items };
  }

  @Get(':id')
  @Permissions('role.view')
  async getOne(@Param('id') id: string) {
    const row = await this.rolesService.getByIdWithPermissions(id);
    if (!row) throw new NotFoundException();
    return row;
  }

  @Patch(':id/permissions')
  @Permissions('role.assign')
  async updatePermissions(@Param('id') id: string, @Body() dto: UpdateRolePermissionsDto) {
    const row = await this.rolesService.updateRolePermissions({
      roleId: id,
      permissionCodes: dto.permissions,
    });
    if (!row) throw new NotFoundException();
    return row;
  }
}
