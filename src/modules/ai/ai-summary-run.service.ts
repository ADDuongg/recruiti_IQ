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
import { Resume } from '../resumes/entities/resume.entity';
import { ResumesRepository } from '../resumes/resumes.repository';
import { AiProviderService } from './ai-provider.service';
import { canRunAiOnResume } from './ai-resume-access.util';
import { AiSummaryService } from './ai-summary.service';
import { AiReport } from './entities/ai-report.entity';
import type { SummarizeResumeDto } from './dto/summarize-resume.dto';

export type SummarizeResumeResponse = {
  summary: string;
  language: 'vi' | 'en';
  resumeId: string;
  aiReportId: string;
};

type RequestContext = {
  httpMethod?: string;
  requestPath?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

@Injectable()
export class AiSummaryRunService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly resumesRepository: ResumesRepository,
    private readonly jobAccess: JobAccessService,
    private readonly aiSummary: AiSummaryService,
    private readonly aiProvider: AiProviderService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async run(
    dto: SummarizeResumeDto,
    actor: { userId: string; role: RBACRole; organizationId: string },
    requestContext?: RequestContext,
  ): Promise<SummarizeResumeResponse> {
    const resume = await this.resumesRepository.findById(dto.resumeId);
    if (!resume) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.jobAccess.assertJobInOrganization(
      resume.jobId,
      actor.organizationId,
    );

    if (!canRunAiOnResume(actor.userId, actor.role, resume.uploadedBy)) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (resume.parseStatus !== 'parsed' || !resume.rawText?.trim()) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const summaryText = await this.aiSummary.summarizeCandidate(
      resume.rawText,
      dto.language,
    );

    const aiReportId = await this.dataSource.transaction(async (manager) => {
      const report = manager.create(AiReport, {
        resumeId: resume._id,
        jobId: resume.jobId,
        candidateId: resume.candidateId,
        reportType: 'summary',
        result: {
          summary: summaryText,
          language: dto.language,
        },
        provider: this.aiProvider.providerLabel,
        model: this.aiProvider.modelLabel,
        status: 'completed',
      });
      const saved = await manager.save(report);
      await manager.update(
        Resume,
        { id: resume._id },
        {
          aiSummary: summaryText,
          aiSummaryLanguage: dto.language,
        },
      );
      return saved.id;
    });

    await this.auditLogService.logEvent({
      eventType: AuditEventType.AI_ACTION,
      action: AuditAction.RUN_AI_SUMMARY,
      actorId: actor.userId,
      actorRole: actor.role,
      resourceType: ResourceType.RESUME,
      resourceId: resume._id,
      httpMethod: requestContext?.httpMethod,
      requestPath: requestContext?.requestPath,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      requestId: requestContext?.requestId,
      metadata: {
        jobId: resume.jobId,
        candidateId: resume.candidateId,
        aiReportId,
        language: dto.language,
      },
    });

    return {
      summary: summaryText,
      language: dto.language,
      resumeId: resume._id,
      aiReportId,
    };
  }
}
