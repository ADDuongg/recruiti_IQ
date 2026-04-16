import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { BulkScreeningRepository } from './bulk-screening.repository';
import { BulkQueueService } from './queues/bulk-queue.service';
import { LocalUploadService } from '../../common/services/local-upload.service';
import { CloudinaryService } from '../../common/services/cloudinary.service';
import { JobAccessService } from '../jobs/job-access.service';
import { ResumesRepository } from '../resumes/resumes.repository';
import { EnvService } from '../../config/env/env.service';

@Injectable()
export class BulkScreeningService {
  constructor(
    private readonly env: EnvService,
    private readonly repo: BulkScreeningRepository,
    private readonly queue: BulkQueueService,
    private readonly localUpload: LocalUploadService,
    private readonly cloudinary: CloudinaryService,
    private readonly resumesRepo: ResumesRepository,
    private readonly jobAccess: JobAccessService,
  ) {}

  async startBulkUpload(args: {
    files: Express.Multer.File[];
    jobId: string;
    organizationId: string;
    createdBy: { userId: string; role: string };
    candidateId?: string;
  }): Promise<{ bulkJobId: string; total: number; resumeIds: string[] }> {
    await this.jobAccess.assertJobInOrganization(
      args.jobId,
      args.organizationId,
    );

    const maxBytes = this.env.maxFileSizeMb * 1024 * 1024;

    const resumeIds: string[] = [];
    const itemsToCreate: {
      originalFileName: string;
      fileUrl: string;
      resumeId: string;
    }[] = [];

    // Create pending resumes + items first, then enqueue parse jobs.
    for (const f of args.files) {
      if (!f.buffer?.length || f.size <= 0 || f.size > maxBytes) {
        continue;
      }
      const fileType = this.detectFileType(f.originalname);
      if (!fileType) continue;

      // Always store locally for worker to read; avoids downloading from Cloudinary.
      const uploadRes = await this.localUpload.saveRawResume({
        buffer: f.buffer,
        originalFileName: f.originalname,
      });

      const publicUploadRes = this.env.isCloudinaryConfigured
        ? await this.cloudinary.uploadRawFile({
            buffer: f.buffer,
            originalFileName: f.originalname,
          })
        : null;

      const resume = await this.resumesRepo.createPending({
        candidateId: args.candidateId ?? randomUUID(),
        jobId: args.jobId,
        uploadedBy: args.createdBy.userId,
        originalFileName: f.originalname,
        fileUrl: uploadRes.url,
        cloudinaryPublicId: uploadRes.publicId,
        publicFileUrl: publicUploadRes?.url,
        publicCloudinaryPublicId: publicUploadRes?.publicId,
        fileType,
        fileSizeBytes: f.size,
      });

      resumeIds.push(resume._id);
      itemsToCreate.push({
        originalFileName: f.originalname,
        fileUrl: uploadRes.url,
        resumeId: resume._id,
      });
    }

    const bulkJob = await this.repo.createJob({
      jobId: args.jobId,
      createdBy: args.createdBy.userId,
      createdByRole: args.createdBy.role,
      total: itemsToCreate.length,
    });

    const savedItems = await this.repo.createItems(bulkJob._id, itemsToCreate);
    await this.repo.startPhase(bulkJob._id, 'parse');
    await this.queue.enqueueParseJobs(
      savedItems.map((item) => ({
        bulkJobId: bulkJob._id,
        itemId: item._id,
        resumeId: item.resumeId!,
        fileUrl: item.fileUrl,
        fileType: this.detectFileType(item.originalFileName) ?? 'pdf',
      })),
    );

    return { bulkJobId: bulkJob._id, total: savedItems.length, resumeIds };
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
