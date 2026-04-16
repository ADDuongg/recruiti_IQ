import { Injectable } from '@nestjs/common';
import { JobAccessService } from '../jobs/job-access.service';
import { CandidatesRepository } from './candidates.repository';
import type { ListCandidatesDto } from './dto/list-candidates.dto';
import type { UpdateCandidateStatusDto } from './dto/update-candidate-status.dto';
import type { AddCandidateNoteDto } from './dto/add-candidate-note.dto';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiReport } from '../ai/entities/ai-report.entity';

@Injectable()
export class CandidatesService {
  constructor(
    private readonly repo: CandidatesRepository,
    @InjectRepository(AiReport)
    private readonly aiReports: Repository<AiReport>,
    private readonly jobAccess: JobAccessService,
  ) {}

  async list(dto: ListCandidatesDto, organizationId: string) {
    await this.jobAccess.assertJobInOrganization(dto.jobId, organizationId);
    return this.repo.list(dto);
  }

  async metrics(jobId: string, organizationId: string) {
    await this.jobAccess.assertJobInOrganization(jobId, organizationId);
    return this.repo.getMetrics(jobId);
  }

  async detail(resumeId: string, organizationId: string) {
    const resume = await this.resolveResume(resumeId);
    if (!resume) {
      throw new AppError({ key: ERROR_KEYS.not_found, statusCode: 404 });
    }
    await this.jobAccess.assertJobInOrganization(resume.jobId, organizationId);

    const reports = await this.aiReports.find({
      where: { resumeId: resume.id },
      order: { createdAt: 'DESC' },
    });

    return {
      candidate: {
        resumeId: resume.id,
        candidateId: resume.candidateId,
        jobId: resume.jobId,
        name: resume.candidateName,
        email: resume.candidateEmail,
        phone: resume.candidatePhone,
        cvUrl:
          resume.publicFileUrl ??
          (resume.fileUrl?.startsWith('local-file://') ? null : resume.fileUrl),
        skills: resume.candidateSkills,
        experienceYears: resume.experienceYears,
        status: resume.candidateStatus,
        notes: resume.candidateNotes ?? [],
        score: resume.aiScore,
        createdAt: resume.createdAt,
      },
      resume: {
        _id: resume.id,
        candidateId: resume.candidateId,
        jobId: resume.jobId,
        uploadedBy: resume.uploadedBy,
        originalFileName: resume.originalFileName,
        fileUrl: resume.fileUrl,
        cloudinaryPublicId: resume.cloudinaryPublicId,
        fileType: resume.fileType,
        fileSizeBytes: resume.fileSizeBytes,
        parseStatus: resume.parseStatus,
        parseError: resume.parseError,
        rawText: resume.rawText,
        parsedData: resume.parsedData,
        aiScore: resume.aiScore,
        scoreBreakdown: resume.scoreBreakdown,
        aiScoreSummary: resume.aiScoreSummary,
        aiSummary: resume.aiSummary,
        aiSummaryLanguage: resume.aiSummaryLanguage,
        createdAt: resume.createdAt,
        updatedAt: resume.updatedAt,
      },
      aiReports: reports.map((r) => ({
        _id: r.id,
        reportType: r.reportType,
        status: r.status,
        provider: r.provider,
        model: r.model,
        result: r.result,
        createdAt: r.createdAt,
      })),
    };
  }

  async updateStatus(
    resumeId: string,
    dto: UpdateCandidateStatusDto,
    organizationId: string,
  ) {
    const resume = await this.resolveResume(resumeId);
    if (!resume) {
      throw new AppError({ key: ERROR_KEYS.not_found, statusCode: 404 });
    }
    await this.jobAccess.assertJobInOrganization(resume.jobId, organizationId);
    await this.repo.updateStatus(resume.id, dto.status);
    return { success: true };
  }

  async addNote(
    resumeId: string,
    dto: AddCandidateNoteDto,
    actor: { userId: string; organizationId: string },
  ) {
    const resume = await this.resolveResume(resumeId);
    if (!resume) {
      throw new AppError({ key: ERROR_KEYS.not_found, statusCode: 404 });
    }
    await this.jobAccess.assertJobInOrganization(
      resume.jobId,
      actor.organizationId,
    );
    const note = await this.repo.addNote({
      resumeId: resume.id,
      text: dto.text,
      createdBy: actor.userId,
    });
    return { note };
  }

  async deleteNote(resumeId: string, noteId: string, organizationId: string) {
    const resume = await this.resolveResume(resumeId);
    if (!resume) {
      throw new AppError({ key: ERROR_KEYS.not_found, statusCode: 404 });
    }
    await this.jobAccess.assertJobInOrganization(resume.jobId, organizationId);
    await this.repo.deleteNote({ resumeId: resume.id, noteId });
    return { success: true };
  }

  private async resolveResume(idOrCandidateId: string) {
    const id = idOrCandidateId.trim();
    if (!id) return null;

    // UUID v4-ish check (accept generic UUID format).
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      );

    if (isUuid) {
      const byId = await this.repo.findByResumeId(id);
      if (byId) return byId;
    }

    return this.repo.findLatestByCandidateId(id);
  }
}
