import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type JwtPayload from '../auth/jwt-payload.type';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { OrganizationMemberStatus } from '../organizations/entities/organization-member.entity';
import { AssignRoleDto } from './dto/assign-role.dto';
import { UpdateMemberStatusDto } from './dto/update-member-status.dto';
import { CompaniesService } from './companies.service';

@Controller('companies')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get(':id/users')
  @Permissions('user.view')
  async listMembers(
    @Param('id', new ParseUUIDPipe({ version: '4' })) companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    this.assertCurrentCompany(companyId, user);
    const items = await this.companiesService.listMembers({ companyId });
    return { items };
  }

  @Post(':id/users/:userId/assign-role')
  @Permissions('role.assign')
  async assignRole(
    @Param('id', new ParseUUIDPipe({ version: '4' })) companyId: string,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: AssignRoleDto,
    @CurrentUser() user: JwtPayload,
  ) {
    this.assertCurrentCompany(companyId, user);
    await this.companiesService.assignRole({
      companyId,
      userId,
      roleId: dto.roleId,
    });
    return { success: true };
  }

  @Patch(':id/users/:userId/status')
  @Permissions('user.manage')
  async updateStatus(
    @Param('id', new ParseUUIDPipe({ version: '4' })) companyId: string,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateMemberStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    this.assertCurrentCompany(companyId, user);
    await this.companiesService.updateMemberStatus({
      companyId,
      userId,
      status: dto.status as OrganizationMemberStatus,
    });
    return { success: true };
  }

  @Get(':id/users/:userId/permissions')
  @Permissions('role.assign')
  async previewPermissions(
    @Param('id', new ParseUUIDPipe({ version: '4' })) companyId: string,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    this.assertCurrentCompany(companyId, user);
    return this.companiesService.getMemberEffectivePermissions({
      companyId,
      userId,
    });
  }

  private assertCurrentCompany(companyId: string, user: JwtPayload) {
    if (user.companyId !== companyId) {
      // Phase 1: Admin UI manages current company only.
      // Switching company can be added later via dedicated auth endpoint.
      throw new ForbiddenException();
    }
  }
}
