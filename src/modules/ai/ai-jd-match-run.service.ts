import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import AuditAction from '../../common/enums/audit-action.enum';
import AuditEventType from '../../common/enums/audit-event-type.enum';
import RBACRole from '../../common/enums/rbac-role.enum';
import ResourceType from '../../common/enums/resource-type.enum';
import { AuditLogService } from '../audit-log/audit-log.service';
import { JobAccessService } from '../jobs/job-access.service';
import { ResumesRepository } from '../resumes/resumes.repository';
import { AiProviderService } from './ai-provider.service';
import { AiJdMatchingService } from './ai-jd-matching.service';
import { AiReport } from './entities/ai-report.entity';
import type { JdMatchDto } from './dto/jd-match.dto';

export type JdMatchItem = {
  resumeId: string;
  candidateId: string;
  matchPercent: number;
  matchedSkills: string[];
  missingSkills: string[];
  recommendation: string;
  parseFailed?: boolean;
  errorReason?: string;
  aiReportId: string;
};

type RequestContext = {
  httpMethod?: string;
  requestPath?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

function canRunJdMatching(role: RBACRole): boolean {
  return (
    role === RBACRole.SUPER_ADMIN ||
    role === RBACRole.HR_MANAGER ||
    role === RBACRole.RECRUITER ||
    role === RBACRole.HIRING_MANAGER
  );
}

@Injectable()
export class AiJdMatchRunService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly resumesRepository: ResumesRepository,
    private readonly jobAccess: JobAccessService,
    private readonly aiJdMatching: AiJdMatchingService,
    private readonly aiProvider: AiProviderService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async run(
    dto: JdMatchDto,
    actor: { userId: string; role: RBACRole; organizationId: string },
    requestContext?: RequestContext,
  ): Promise<JdMatchItem[]> {
    if (!canRunJdMatching(actor.role)) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    await this.jobAccess.assertJobInOrganization(
      dto.jobId,
      actor.organizationId,
    );

    const resumes = await this.resumesRepository.findByJobId(dto.jobId);
    if (resumes.length === 0) {
      return [];
    }

    const MAX_RESUMES_PER_JOB = 200;
    if (resumes.length > MAX_RESUMES_PER_JOB) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
        publicMessage: `Job có quá nhiều CV để chạy matching trực tiếp (>${MAX_RESUMES_PER_JOB}). Hãy chạy theo batch/queue.`,
      });
    }

    // Compute outcomes (LLM calls) outside transaction.
    const computed = await this.computeMatches(resumes, dto.jobDescription);

    const saved = await this.dataSource.transaction(async (manager) => {
      const rows = computed.map((c) =>
        manager.create(AiReport, {
          resumeId: c.resumeId,
          jobId: dto.jobId,
          candidateId: c.candidateId,
          reportType: 'jd_matching',
          result: {
            matchPercent: c.matchPercent,
            matchedSkills: c.matchedSkills,
            missingSkills: c.missingSkills,
            recommendation: c.recommendation,
            parseFailed: c.parseFailed ?? false,
            errorReason: c.errorReason ?? null,
          },
          provider: this.aiProvider.providerLabel,
          model: this.aiProvider.modelLabel,
          status: c.parseFailed ? 'failed' : 'completed',
        }),
      );
      return manager.save(rows);
    });

    const idByResumeId = new Map(saved.map((r) => [r.resumeId, r.id]));
    const response = computed
      .map((c) => ({ ...c, aiReportId: idByResumeId.get(c.resumeId) ?? '' }))
      .sort((a, b) => b.matchPercent - a.matchPercent);

    await this.auditLogService.logEvent({
      eventType: AuditEventType.AI_ACTION,
      action: AuditAction.RUN_JD_MATCHING,
      actorId: actor.userId,
      actorRole: actor.role,
      resourceType: ResourceType.JOB,
      resourceId: dto.jobId,
      httpMethod: requestContext?.httpMethod,
      requestPath: requestContext?.requestPath,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      requestId: requestContext?.requestId,
      metadata: {
        jobId: dto.jobId,
        resumeCount: resumes.length,
      },
    });

    return response;
  }

  private async computeMatches(
    resumes: Awaited<ReturnType<ResumesRepository['findByJobId']>>,
    jobDescription: string,
  ): Promise<Omit<JdMatchItem, 'aiReportId'>[]> {
    const chunkSize = 5;
    const out: Omit<JdMatchItem, 'aiReportId'>[] = [];

    for (let i = 0; i < resumes.length; i += chunkSize) {
      const chunk = resumes.slice(i, i + chunkSize);
      const chunkResults = await Promise.all(
        chunk.map(async (r) => {
          if (r.parseStatus !== 'parsed' || !r.rawText?.trim()) {
            return {
              resumeId: r._id,
              candidateId: r.candidateId,
              matchPercent: 0,
              matchedSkills: [],
              missingSkills: [],
              recommendation: 'not_match',
              parseFailed: true,
              errorReason: 'resume_not_parsed',
            };
          }

          let outcome: Awaited<
            ReturnType<AiJdMatchingService['matchWithJD']>
          > | null = null;
          try {
            outcome = await this.aiJdMatching.matchWithJD(
              r.rawText,
              jobDescription,
            );
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'ai_provider_failed';
            return {
              resumeId: r._id,
              candidateId: r.candidateId,
              matchPercent: 0,
              matchedSkills: [],
              missingSkills: [],
              recommendation: 'not_match',
              parseFailed: true,
              errorReason: msg,
            };
          }
          return {
            resumeId: r._id,
            candidateId: r.candidateId,
            matchPercent: outcome.matchPercent,
            matchedSkills: outcome.matchedSkills,
            missingSkills: outcome.missingSkills,
            recommendation: outcome.recommendation,
            parseFailed: outcome.parseFailed,
            errorReason: outcome.parseFailed
              ? 'model_output_invalid'
              : undefined,
          };
        }),
      );
      out.push(...chunkResults);
    }
    return out;
  }
}
