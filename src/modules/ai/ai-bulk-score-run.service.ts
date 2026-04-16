import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import AuditAction from '../../common/enums/audit-action.enum';
import AuditEventType from '../../common/enums/audit-event-type.enum';
import RBACRole from '../../common/enums/rbac-role.enum';
import ResourceType from '../../common/enums/resource-type.enum';
import { AuditLogService } from '../audit-log/audit-log.service';
import { JobAccessService } from '../jobs/job-access.service';
import { BulkScreeningRepository } from '../bulk-screening/bulk-screening.repository';
import { BulkQueueService } from '../bulk-screening/queues/bulk-queue.service';
import { ResumesRepository } from '../resumes/resumes.repository';
import type { BulkScoreDto } from './dto/bulk-score.dto';

type RequestContext = {
  httpMethod?: string;
  requestPath?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

function canRunBulkScore(role: RBACRole): boolean {
  return (
    role === RBACRole.SUPER_ADMIN ||
    role === RBACRole.HR_MANAGER ||
    role === RBACRole.RECRUITER ||
    role === RBACRole.HIRING_MANAGER
  );
}

@Injectable()
export class AiBulkScoreRunService {
  constructor(
    private readonly bulkRepo: BulkScreeningRepository,
    private readonly bulkQueue: BulkQueueService,
    private readonly resumesRepo: ResumesRepository,
    private readonly jobAccess: JobAccessService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async run(
    dto: BulkScoreDto,
    actor: { userId: string; role: RBACRole; organizationId: string },
    requestContext?: RequestContext,
  ) {
    if (!canRunBulkScore(actor.role)) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const bulkJobId = dto.bulkJobId?.trim();
    const jobId = dto.jobId?.trim();

    if (!bulkJobId && !jobId) {
      throw new AppError({
        key: ERROR_KEYS.required,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const bulkJob = bulkJobId
      ? await this.bulkRepo.findJobById(bulkJobId)
      : null;
    if (!bulkJob && jobId) {
      // Find latest bulk job for jobId (simple: pick newest by scanning items table is not ideal).
      // For now, require bulkJobId for durable progress.
      throw new AppError({
        key: ERROR_KEYS.required,
        statusCode: HttpStatus.BAD_REQUEST,
        publicMessage:
          'Thiếu bulkJobId. Vui lòng chạy bulk-upload trước và dùng bulkJobId để bulk score.',
      });
    }
    if (!bulkJob) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.jobAccess.assertJobInOrganization(
      bulkJob.jobId,
      actor.organizationId,
    );

    const isOwner = bulkJob.createdBy === actor.userId;
    const isAdmin =
      actor.role === RBACRole.SUPER_ADMIN || actor.role === RBACRole.HR_MANAGER;
    if (!isOwner && !isAdmin) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const items = await this.bulkRepo.listItemsByJobId(bulkJob._id);
    const toScore = items.filter((i) => i.resumeId && i.status === 'parsed');
    if (toScore.length === 0) {
      return { bulkJobId: bulkJob._id, enqueued: 0 };
    }

    // Reset counts for score phase by marking job running and setting total=toScore.length.
    // We'll keep `total` from upload; progress uses processed counters for each phase.
    await this.bulkRepo.startPhase(bulkJob._id, 'score');

    await this.bulkQueue.enqueueScoreJobs(
      toScore.map((it) => ({
        bulkJobId: bulkJob._id,
        itemId: it._id,
        resumeId: it.resumeId!,
        jobDescription: dto.jobDescription,
      })),
    );

    await this.auditLogService.logEvent({
      eventType: AuditEventType.AI_ACTION,
      action: AuditAction.RUN_BULK_SCREENING,
      actorId: actor.userId,
      actorRole: actor.role,
      resourceType: ResourceType.JOB,
      resourceId: bulkJob.jobId,
      httpMethod: requestContext?.httpMethod,
      requestPath: requestContext?.requestPath,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      requestId: requestContext?.requestId,
      metadata: {
        bulkJobId: bulkJob._id,
        jobId: bulkJob.jobId,
        resumeCount: toScore.length,
      },
    });

    return { bulkJobId: bulkJob._id, enqueued: toScore.length };
  }
}
