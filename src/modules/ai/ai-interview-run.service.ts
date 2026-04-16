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
import { JobsRepository } from '../jobs/jobs.repository';
import { ResumesRepository } from '../resumes/resumes.repository';
import { AiProviderService } from './ai-provider.service';
import { canRunAiOnResume } from './ai-resume-access.util';
import { AiInterviewService } from './ai-interview.service';
import { AiReport } from './entities/ai-report.entity';
import type { InterviewQuestionsDto } from './dto/interview-questions.dto';

export type InterviewQuestionsResponse = {
  questions: {
    question: string;
    category: 'technical' | 'behavioral' | 'situational';
    difficulty: 'easy' | 'medium' | 'hard';
  }[];
  parseFailed?: boolean;
  resumeId: string;
  jobId: string;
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
export class AiInterviewRunService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly resumesRepository: ResumesRepository,
    private readonly jobsRepository: JobsRepository,
    private readonly jobAccess: JobAccessService,
    private readonly aiInterview: AiInterviewService,
    private readonly aiProvider: AiProviderService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async run(
    dto: InterviewQuestionsDto,
    actor: { userId: string; role: RBACRole; organizationId: string },
    requestContext?: RequestContext,
  ): Promise<InterviewQuestionsResponse> {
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

    if (resume.jobId !== dto.jobId) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (resume.parseStatus !== 'parsed' || !resume.rawText?.trim()) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const job = await this.jobsRepository.findById(dto.jobId);
    const jobDescription =
      (dto.jobDescription?.trim() ? dto.jobDescription.trim() : null) ??
      job?.description ??
      null;
    if (!jobDescription) {
      throw new AppError({
        key: ERROR_KEYS.required,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const outcome = await this.aiInterview.generateQuestions(
      resume.rawText,
      jobDescription,
      dto.language,
    );

    const aiReportId = await this.dataSource.transaction(async (manager) => {
      const report = manager.create(AiReport, {
        resumeId: resume._id,
        jobId: dto.jobId,
        candidateId: resume.candidateId,
        reportType: 'interview_questions',
        result: {
          questions: outcome.questions,
          language: dto.language,
          parseFailed: outcome.parseFailed ?? false,
        },
        provider: this.aiProvider.providerLabel,
        model: this.aiProvider.modelLabel,
        status: outcome.parseFailed ? 'failed' : 'completed',
      });
      const saved = await manager.save(report);
      return saved.id;
    });

    await this.auditLogService.logEvent({
      eventType: AuditEventType.AI_ACTION,
      action: AuditAction.GENERATE_INTERVIEW_QUESTIONS,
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
        jobId: dto.jobId,
        aiReportId,
        language: dto.language,
        questionCount: outcome.questions.length,
      },
    });

    return {
      questions: outcome.questions,
      parseFailed: outcome.parseFailed,
      resumeId: resume._id,
      jobId: dto.jobId,
      aiReportId,
    };
  }
}
