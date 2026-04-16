import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import { JobsRepository } from '../jobs/jobs.repository';
import type {
  FunnelReportQueryDto,
  JobScopedReportQueryDto,
  TimeSavedReportQueryDto,
} from './dto/reports-query.dto';
import { ReportsRepository } from './reports.repository';

/** Rough estimate: minutes saved per successful AI report (scoring, summary, …). */
const MINUTES_PER_COMPLETED_AI_ACTION = 2;
const TOP_SKILLS_LIMIT = 50;
const DEFAULT_TIME_SAVED_RANGE_DAYS = 30;

@Injectable()
export class ReportsService {
  constructor(
    private readonly reportsRepo: ReportsRepository,
    private readonly jobsRepo: JobsRepository,
  ) {}

  async funnel(dto: FunnelReportQueryDto, organizationId: string) {
    await this.assertJobInTenant(dto.jobId.trim(), organizationId);
    const from = dto.from ? new Date(dto.from) : undefined;
    const to = dto.to ? new Date(dto.to) : undefined;
    return this.reportsRepo.getFunnel({
      jobId: dto.jobId.trim(),
      from,
      to,
    });
  }

  async scoreDistribution(
    dto: JobScopedReportQueryDto,
    organizationId: string,
  ) {
    await this.assertJobInTenant(dto.jobId.trim(), organizationId);
    return this.reportsRepo.getScoreDistribution(dto.jobId.trim());
  }

  async skillsFrequency(dto: JobScopedReportQueryDto, organizationId: string) {
    await this.assertJobInTenant(dto.jobId.trim(), organizationId);
    return this.reportsRepo.getSkillsFrequency(
      dto.jobId.trim(),
      TOP_SKILLS_LIMIT,
    );
  }

  async timeSaved(dto: TimeSavedReportQueryDto, organizationId: string) {
    const { from, to } = this.resolveTimeSavedRange(dto);
    const totalAiActions = await this.reportsRepo.countCompletedAiReports({
      from,
      to,
      organizationId,
    });
    const estimatedMinutesSaved =
      totalAiActions * MINUTES_PER_COMPLETED_AI_ACTION;
    const equivalentHours = Math.round((estimatedMinutesSaved / 60) * 10) / 10;
    return {
      totalAiActions,
      estimatedMinutesSaved,
      equivalentHours,
    };
  }

  private resolveTimeSavedRange(dto: TimeSavedReportQueryDto): {
    from: Date;
    to: Date;
  } {
    const to = dto.to ? new Date(dto.to) : new Date();
    let from: Date;
    if (dto.from) {
      from = new Date(dto.from);
    } else if (!dto.to) {
      from = new Date(
        to.getTime() - DEFAULT_TIME_SAVED_RANGE_DAYS * 24 * 60 * 60 * 1000,
      );
    } else {
      from = new Date(
        to.getTime() - DEFAULT_TIME_SAVED_RANGE_DAYS * 24 * 60 * 60 * 1000,
      );
    }
    if (from > to) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
        publicMessage: '`from` must be before or equal to `to`',
      });
    }
    return { from, to };
  }

  private async assertJobInTenant(
    jobId: string,
    organizationId: string,
  ): Promise<void> {
    const job = await this.jobsRepo.findByIdForOrganization(
      jobId,
      organizationId,
    );
    if (!job) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
  }
}
