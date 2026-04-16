import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type AuditAction from '../../common/enums/audit-action.enum';
import type AuditEventType from '../../common/enums/audit-event-type.enum';
import type RBACRole from '../../common/enums/rbac-role.enum';
import type ResourceType from '../../common/enums/resource-type.enum';
import { AuditLog } from './entities/audit-log.entity';

export type CreateAuditLogInput = {
  eventType: AuditEventType;
  action: AuditAction;
  actorId: string;
  actorRole: RBACRole;
  targetUserId?: string;
  resourceType: ResourceType;
  resourceId?: string;
  httpMethod?: string;
  requestPath?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  changedData?: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  };
  metadata?: Record<string, unknown>;
  reason?: string;
};

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly repo: Repository<AuditLog>,
  ) {}

  async logEvent(input: CreateAuditLogInput): Promise<void> {
    try {
      const redacted = this.redact(input);
      await this.repo.save(
        this.repo.create({
          eventType: redacted.eventType,
          action: redacted.action,
          actorId: redacted.actorId,
          actorRole: redacted.actorRole,
          targetUserId: redacted.targetUserId ?? null,
          resourceType: redacted.resourceType,
          resourceId: redacted.resourceId ?? null,
          httpMethod: redacted.httpMethod ?? null,
          requestPath: redacted.requestPath ?? null,
          ipAddress: redacted.ipAddress ?? null,
          userAgent: redacted.userAgent ?? null,
          requestId: redacted.requestId ?? null,
          changedData: redacted.changedData ?? null,
          metadata: redacted.metadata ?? null,
          reason: redacted.reason ?? null,
        }),
      );
    } catch (err) {
      // Fail-open: never break business flow
      this.logger.error('AuditLogService.logEvent failed', err as Error);
    }
  }

  private redact(input: CreateAuditLogInput): CreateAuditLogInput {
    const sensitiveKeys = [
      'password',
      'token',
      'accesstoken',
      'refreshtoken',
      'apikey',
      'secret',
      'otp',
      'authorization',
      'cookie',
      'x-api-key',
    ];

    const clean = JSON.parse(JSON.stringify(input)) as CreateAuditLogInput;

    const sanitize = (obj: Record<string, unknown>) => {
      for (const key of Object.keys(obj)) {
        const v = obj[key];
        if (sensitiveKeys.some((k) => key.toLowerCase().includes(k))) {
          obj[key] = 'REDACTED';
          continue;
        }
        if (v && typeof v === 'object') sanitize(v as Record<string, unknown>);
      }
    };

    if (clean.changedData?.before) sanitize(clean.changedData.before);
    if (clean.changedData?.after) sanitize(clean.changedData.after);
    if (clean.metadata) sanitize(clean.metadata);

    return clean;
  }
}
