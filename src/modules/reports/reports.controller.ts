import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type JwtPayload from '../auth/jwt-payload.type';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import {
  FunnelReportQueryDto,
  JobScopedReportQueryDto,
  TimeSavedReportQueryDto,
} from './dto/reports-query.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('funnel')
  @Permissions('report.view')
  funnel(
    @Query() query: FunnelReportQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reportsService.funnel(query, user.organizationId);
  }

  @Get('score-distribution')
  @Permissions('report.view')
  scoreDistribution(
    @Query() query: JobScopedReportQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reportsService.scoreDistribution(query, user.organizationId);
  }

  @Get('skills-frequency')
  @Permissions('report.view')
  skillsFrequency(
    @Query() query: JobScopedReportQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reportsService.skillsFrequency(query, user.organizationId);
  }

  @Get('time-saved')
  @Permissions('report.view')
  timeSaved(
    @Query() query: TimeSavedReportQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reportsService.timeSaved(query, user.organizationId);
  }
}
