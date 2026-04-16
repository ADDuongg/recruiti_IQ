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
import { AiMissingSkillsService } from './ai-missing-skills.service';
import { AiReport } from './entities/ai-report.entity';
import type { MissingSkillsDto } from './dto/missing-skills.dto';

export type MissingSkillsResponse = {
  missingSkills: {
    skill: string;
    importance: 'required' | 'preferred';
    suggestion: string;
  }[];
  presentSkills: string[];
  skillCoveragePercent: number;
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

function extractResumeSkills(parsedData?: Record<string, unknown>): string[] {
  const skills = parsedData?.skills;
  if (!Array.isArray(skills)) return [];
  return skills
    .filter((x) => typeof x === 'string')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200);
}

@Injectable()
export class AiMissingSkillsRunService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly resumesRepository: ResumesRepository,
    private readonly jobsRepository: JobsRepository,
    private readonly jobAccess: JobAccessService,
    private readonly aiMissingSkills: AiMissingSkillsService,
    private readonly aiProvider: AiProviderService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async run(
    dto: MissingSkillsDto,
    actor: { userId: string; role: RBACRole; organizationId: string },
    requestContext?: RequestContext,
  ): Promise<MissingSkillsResponse> {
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

    if (resume.parseStatus !== 'parsed') {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const job = await this.jobsRepository.findById(dto.jobId);
    const jobRequirements =
      (dto.jobDescription?.trim() ? dto.jobDescription.trim() : null) ??
      job?.description?.trim() ??
      null;
    if (!jobRequirements) {
      throw new AppError({
        key: ERROR_KEYS.required,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const resumeSkills = extractResumeSkills(resume.parsedData);
    const outcome = await this.aiMissingSkills.detectMissingSkills(
      resumeSkills,
      jobRequirements,
    );

    const aiReportId = await this.dataSource.transaction(async (manager) => {
      const report = manager.create(AiReport, {
        resumeId: resume._id,
        jobId: dto.jobId,
        candidateId: resume.candidateId,
        reportType: 'missing_skills',
        result: {
          missingSkills: outcome.missingSkills,
          presentSkills: outcome.presentSkills,
          skillCoveragePercent: outcome.skillCoveragePercent,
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
      action: AuditAction.RUN_MISSING_SKILLS,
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
        skillCoveragePercent: outcome.skillCoveragePercent,
      },
    });

    return {
      missingSkills: outcome.missingSkills,
      presentSkills: outcome.presentSkills,
      skillCoveragePercent: outcome.skillCoveragePercent,
      parseFailed: outcome.parseFailed,
      resumeId: resume._id,
      jobId: dto.jobId,
      aiReportId,
    };
  }
}
