import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { toLegacyRbacRole } from '../../common/utils/legacy-rbac-role.util';
import type JwtPayload from '../auth/jwt-payload.type';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { CreateJobDto } from './dto/create-job.dto';
import { ListJobsDto } from './dto/list-jobs.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { JobsService } from './jobs.service';

@Controller('jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  @Permissions('job.view')
  async list(@Query() query: ListJobsDto, @CurrentUser() user: JwtPayload) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.jobsService.list(
      query,
      user.organizationId,
    );
    return { items, total, page, pageSize };
  }

  @Post()
  @Permissions('job.create')
  async create(@Body() dto: CreateJobDto, @CurrentUser() user: JwtPayload) {
    return this.jobsService.create(dto, {
      userId: user.sub,
      role: toLegacyRbacRole(user.legacyRole),
      organizationId: user.organizationId,
    });
  }

  @Get(':id')
  @Permissions('job.view')
  getOne(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.jobsService.getById(id, user.organizationId);
  }

  @Patch(':id')
  @Permissions('job.edit')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateJobDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.jobsService.update(id, dto, {
      role: toLegacyRbacRole(user.legacyRole),
      organizationId: user.organizationId,
    });
  }

  @Delete(':id')
  @Permissions('job.delete')
  remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.jobsService.remove(id, {
      role: toLegacyRbacRole(user.legacyRole),
      organizationId: user.organizationId,
    });
  }
}
