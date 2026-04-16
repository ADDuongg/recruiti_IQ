import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Resume } from './entities/resume.entity';

export type ResumeLean = {
  _id: string;
  candidateId: string;
  candidateName?: string;
  candidateEmail?: string;
  candidatePhone?: string;
  jobId: string;
  uploadedBy: string;
  originalFileName: string;
  fileUrl: string;
  cloudinaryPublicId: string;
  publicFileUrl?: string;
  publicCloudinaryPublicId?: string;
  fileType: string;
  fileSizeBytes: number;
  rawText?: string;
  parsedData?: Record<string, unknown>;
  candidateSkills?: string[];
  experienceYears?: number;
  candidateStatus: string;
  candidateNotes: {
    id: string;
    text: string;
    createdAt: string;
    createdBy: string;
  }[];
  parseStatus: string;
  parseError?: string;
  aiScore?: number;
  scoreBreakdown?: Record<string, number>;
  aiScoreSummary?: string;
  aiSummary?: string;
  aiSummaryLanguage?: string;
  createdAt: Date;
  updatedAt: Date;
};

type CreateResumeArgs = {
  candidateId: string;
  jobId: string;
  uploadedBy: string;
  originalFileName: string;
  fileUrl: string;
  cloudinaryPublicId: string;
  publicFileUrl?: string;
  publicCloudinaryPublicId?: string;
  fileType: string;
  fileSizeBytes: number;
};

@Injectable()
export class ResumesRepository {
  constructor(
    @InjectRepository(Resume)
    private readonly repo: Repository<Resume>,
  ) {}

  async createPending(args: CreateResumeArgs): Promise<ResumeLean> {
    const inserted = await this.repo.save(
      this.repo.create({
        candidateId: args.candidateId,
        jobId: args.jobId,
        uploadedBy: args.uploadedBy,
        originalFileName: args.originalFileName,
        fileUrl: args.fileUrl,
        cloudinaryPublicId: args.cloudinaryPublicId,
        publicFileUrl: args.publicFileUrl ?? null,
        publicCloudinaryPublicId: args.publicCloudinaryPublicId ?? null,
        fileType: args.fileType,
        fileSizeBytes: args.fileSizeBytes,
        parseStatus: 'pending',
      }),
    );
    return this.toLean(inserted);
  }

  async markParsed(
    id: string,
    args: { rawText: string; parsedData: Record<string, unknown> },
  ): Promise<void> {
    const extracted = this.extractCandidateFields(args.parsedData);
    await this.repo.update(
      { id },
      {
        rawText: args.rawText,
        parsedData: args.parsedData as object,
        candidateName: extracted.name,
        candidateEmail: extracted.email,
        candidatePhone: extracted.phone,
        candidateSkills: extracted.skills,
        experienceYears: extracted.experienceYears,
        parseStatus: 'parsed',
        parseError: null,
      },
    );
  }

  async markFailed(id: string, parseError: string): Promise<void> {
    await this.repo.update({ id }, { parseStatus: 'failed', parseError });
  }

  async findByJobId(jobId: string): Promise<ResumeLean[]> {
    const rows = await this.repo.find({
      where: { jobId },
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => this.toLean(r));
  }

  async findById(id: string): Promise<ResumeLean | null> {
    const r = await this.repo.findOne({ where: { id } });
    return r ? this.toLean(r) : null;
  }

  async updateAiScore(
    id: string,
    args: {
      aiScore: number;
      scoreBreakdown: Record<string, number>;
      aiScoreSummary: string;
    },
  ): Promise<void> {
    await this.repo.update(
      { id },
      {
        aiScore: args.aiScore,
        scoreBreakdown: args.scoreBreakdown as object,
        aiScoreSummary: args.aiScoreSummary,
      },
    );
  }

  private toLean(r: Resume): ResumeLean {
    return {
      _id: r.id,
      candidateId: r.candidateId,
      candidateName: r.candidateName ?? undefined,
      candidateEmail: r.candidateEmail ?? undefined,
      candidatePhone: r.candidatePhone ?? undefined,
      jobId: r.jobId,
      uploadedBy: r.uploadedBy,
      originalFileName: r.originalFileName,
      fileUrl: r.fileUrl,
      cloudinaryPublicId: r.cloudinaryPublicId,
      publicFileUrl: r.publicFileUrl ?? undefined,
      publicCloudinaryPublicId: r.publicCloudinaryPublicId ?? undefined,
      fileType: r.fileType,
      fileSizeBytes: r.fileSizeBytes,
      rawText: r.rawText ?? undefined,
      parsedData: r.parsedData ?? undefined,
      candidateSkills: r.candidateSkills ?? undefined,
      experienceYears: r.experienceYears ?? undefined,
      candidateStatus: r.candidateStatus,
      candidateNotes: r.candidateNotes ?? [],
      parseStatus: r.parseStatus,
      parseError: r.parseError ?? undefined,
      aiScore: r.aiScore ?? undefined,
      scoreBreakdown: r.scoreBreakdown ?? undefined,
      aiScoreSummary: r.aiScoreSummary ?? undefined,
      aiSummary: r.aiSummary ?? undefined,
      aiSummaryLanguage: r.aiSummaryLanguage ?? undefined,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  private extractCandidateFields(parsedData: Record<string, unknown>): {
    name: string | null;
    email: string | null;
    phone: string | null;
    skills: string[] | null;
    experienceYears: number | null;
  } {
    const name =
      typeof parsedData.name === 'string' && parsedData.name.trim()
        ? parsedData.name.trim()
        : null;
    const email =
      typeof parsedData.email === 'string' && parsedData.email.trim()
        ? parsedData.email.trim()
        : null;
    const phone =
      typeof parsedData.phone === 'string' && parsedData.phone.trim()
        ? parsedData.phone.trim()
        : null;

    const skillsRaw = (parsedData as { skills?: unknown }).skills;
    const skills =
      Array.isArray(skillsRaw) && skillsRaw.every((s) => typeof s === 'string')
        ? skillsRaw.map((s) => s.trim()).filter(Boolean)
        : null;

    const expRaw = (parsedData as { experienceYears?: unknown })
      .experienceYears;
    const experienceYears =
      typeof expRaw === 'number' && Number.isFinite(expRaw) ? expRaw : null;

    return { name, email, phone, skills, experienceYears };
  }
}
