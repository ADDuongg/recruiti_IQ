import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import RBACRole from '../../common/enums/rbac-role.enum';
import { JobAccessService } from '../jobs/job-access.service';
import { BulkScreeningRepository } from './bulk-screening.repository';
import type JwtPayload from '../auth/jwt-payload.type';

@Controller('bulk-screening')
@UseGuards(JwtAuthGuard)
export class BulkScreeningController {
  constructor(
    private readonly repo: BulkScreeningRepository,
    private readonly jobAccess: JobAccessService,
  ) {}

  @Get(':bulkJobId')
  async getJob(
    @Param('bulkJobId') bulkJobId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const job = await this.repo.findJobById(bulkJobId);
    if (!job) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: 404,
      });
    }

    await this.jobAccess.assertJobInOrganization(
      job.jobId,
      user.organizationId,
    );

    const isOwner = job.createdBy === user.sub;
    const isAdmin =
      user.legacyRole === RBACRole.SUPER_ADMIN ||
      user.legacyRole === RBACRole.HR_MANAGER;
    if (!isOwner && !isAdmin) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: 403,
      });
    }
    const items = await this.repo.listItemsByJobId(bulkJobId);
    return { job, items };
  }
}
