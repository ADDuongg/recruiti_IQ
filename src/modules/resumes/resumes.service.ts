import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import AuditAction from '../../common/enums/audit-action.enum';
import AuditEventType from '../../common/enums/audit-event-type.enum';
import ResourceType from '../../common/enums/resource-type.enum';
import { CloudinaryService } from '../../common/services/cloudinary.service';
import { LocalUploadService } from '../../common/services/local-upload.service';
import { EnvService } from '../../config/env/env.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { JobAccessService } from '../jobs/job-access.service';
import { CvParserService } from './cv-parser.service';
import { ResumesRepository } from './resumes.repository';
import type RBACRole from '../../common/enums/rbac-role.enum';

type UploadAndParseArgs = {
  file: Express.Multer.File;
  jobId: string;
  candidateId: string;
  organizationId: string;
  uploadedBy: { userId: string; role: string };
  requestContext?: {
    httpMethod?: string;
    requestPath?: string;
    ipAddress?: string;
    userAgent?: string;
    requestId?: string;
  };
};

@Injectable()
export class ResumesService {
  constructor(
    private readonly cloudinaryService: CloudinaryService,
    private readonly localUploadService: LocalUploadService,
    private readonly resumesRepository: ResumesRepository,
    private readonly cvParserService: CvParserService,
    private readonly auditLogService: AuditLogService,
    private readonly env: EnvService,
    private readonly jobAccess: JobAccessService,
  ) {}

  async uploadAndParse(args: UploadAndParseArgs) {
    await this.jobAccess.assertJobInOrganization(
      args.jobId,
      args.organizationId,
    );

    if (!args.file.buffer?.length || args.file.size <= 0) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const maxBytes = this.env.maxFileSizeMb * 1024 * 1024;
    if (args.file.size > maxBytes) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const fileType = this.detectFileType(args.file.originalname);
    if (!fileType) {
      throw new AppError({
        key: ERROR_KEYS.invalid,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const uploadResult = this.env.isCloudinaryConfigured
      ? await this.cloudinaryService.uploadRawFile({
          buffer: args.file.buffer,
          originalFileName: args.file.originalname,
        })
      : await this.localUploadService.saveRawResume({
          buffer: args.file.buffer,
          originalFileName: args.file.originalname,
        });

    const resume = await this.resumesRepository.createPending({
      candidateId: args.candidateId,
      jobId: args.jobId,
      uploadedBy: args.uploadedBy.userId,
      originalFileName: args.file.originalname,
      fileUrl: uploadResult.url,
      cloudinaryPublicId: uploadResult.publicId,
      publicFileUrl: this.env.isCloudinaryConfigured
        ? uploadResult.url
        : undefined,
      publicCloudinaryPublicId: this.env.isCloudinaryConfigured
        ? uploadResult.publicId
        : undefined,
      fileType,
      fileSizeBytes: args.file.size,
    });

    await this.auditLogService.logEvent({
      eventType: AuditEventType.CRUD,
      action: AuditAction.UPLOAD_CV,
      actorId: args.uploadedBy.userId,
      actorRole: args.uploadedBy.role as RBACRole,
      resourceType: ResourceType.RESUME,
      resourceId: resume._id,
      httpMethod: args.requestContext?.httpMethod,
      requestPath: args.requestContext?.requestPath,
      ipAddress: args.requestContext?.ipAddress,
      userAgent: args.requestContext?.userAgent,
      requestId: args.requestContext?.requestId,
      metadata: {
        jobId: args.jobId,
        candidateId: args.candidateId,
        fileType,
        fileSizeBytes: args.file.size,
        cloudinaryPublicId: uploadResult.publicId,
      },
    });

    try {
      const rawText = await this.cvParserService.extractText({
        buffer: args.file.buffer,
        fileType,
      });
      const parsedData =
        await this.cvParserService.parseStructuredData(rawText);
      await this.resumesRepository.markParsed(resume._id, {
        rawText,
        parsedData,
      });
      return { ...resume, rawText, parsedData, parseStatus: 'parsed' };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'parse_failed';
      await this.resumesRepository.markFailed(resume._id, reason);
      return { ...resume, parseStatus: 'failed', parseError: reason };
    }
  }

  async listByJobId(jobId: string, organizationId: string) {
    await this.jobAccess.assertJobInOrganization(jobId, organizationId);
    return this.resumesRepository.findByJobId(jobId);
  }

  private detectFileType(
    originalFileName: string,
  ): 'pdf' | 'docx' | 'txt' | null {
    const lower = originalFileName.toLowerCase();
    if (lower.endsWith('.pdf')) return 'pdf';
    if (lower.endsWith('.docx')) return 'docx';
    if (lower.endsWith('.txt')) return 'txt';
    return null;
  }
}
