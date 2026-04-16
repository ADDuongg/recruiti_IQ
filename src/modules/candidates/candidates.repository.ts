import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, type SelectQueryBuilder, Repository } from 'typeorm';
import { Resume } from '../resumes/entities/resume.entity';
import type { ListCandidatesDto } from './dto/list-candidates.dto';
import { randomUUID } from 'node:crypto';

export type CandidateListItem = {
  resumeId: string;
  candidateId: string;
  jobId: string;
  name?: string;
  email?: string;
  phone?: string;
  score?: number;
  experienceYears?: number;
  skills?: string[];
  status: string;
  notes: { id: string; text: string; createdAt: string; createdBy: string }[];
  createdAt: Date;
};

@Injectable()
export class CandidatesRepository {
  constructor(
    @InjectRepository(Resume)
    private readonly resumes: Repository<Resume>,
  ) {}

  async list(dto: ListCandidatesDto): Promise<{
    items: CandidateListItem[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const qb: SelectQueryBuilder<Resume> = this.resumes.createQueryBuilder('r');
    qb.where('r.jobId = :jobId', { jobId: dto.jobId });

    if (typeof dto.scoreMin === 'number') {
      qb.andWhere('COALESCE(r.aiScore, 0) >= :scoreMin', {
        scoreMin: dto.scoreMin,
      });
    }
    if (typeof dto.scoreMax === 'number') {
      qb.andWhere('COALESCE(r.aiScore, 0) <= :scoreMax', {
        scoreMax: dto.scoreMax,
      });
    }

    if (dto.status?.trim()) {
      qb.andWhere('r.candidateStatus = :status', { status: dto.status.trim() });
    }

    const skills = dto.skills
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (skills?.length) {
      qb.andWhere('r.candidateSkills && :skills', { skills });
    }

    const search = dto.search?.trim();
    if (search) {
      qb.andWhere(
        new Brackets((b) => {
          b.where('r.candidateName ILIKE :q', { q: `%${search}%` })
            .orWhere('r.candidateEmail ILIKE :q', { q: `%${search}%` })
            .orWhere('r.candidatePhone ILIKE :q', { q: `%${search}%` });
        }),
      );
    }

    const sortBy = dto.sortBy ?? 'createdAt';
    const sortDir = dto.sortDir ?? 'desc';

    if (sortBy === 'score') {
      qb.orderBy(
        'r.aiScore',
        sortDir.toUpperCase() as 'ASC' | 'DESC',
        'NULLS LAST',
      );
    }
    if (sortBy === 'experienceYears') {
      qb.orderBy(
        'r.experienceYears',
        sortDir.toUpperCase() as 'ASC' | 'DESC',
        'NULLS LAST',
      );
    }
    if (sortBy === 'createdAt') {
      qb.orderBy('r.createdAt', sortDir.toUpperCase() as 'ASC' | 'DESC');
    }

    const [rows, total]: [Resume[], number] = await qb
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();

    const items: CandidateListItem[] = rows.map((r) => ({
      resumeId: r.id,
      candidateId: r.candidateId,
      jobId: r.jobId,
      name: r.candidateName ?? undefined,
      email: r.candidateEmail ?? undefined,
      phone: r.candidatePhone ?? undefined,
      score: r.aiScore ?? undefined,
      experienceYears: r.experienceYears ?? undefined,
      skills: r.candidateSkills ?? undefined,
      status: r.candidateStatus,
      notes: (r.candidateNotes ?? []) as unknown as CandidateListItem['notes'],
      createdAt: r.createdAt,
    }));

    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  async getMetrics(jobId: string): Promise<{
    totalCvs: number;
    strongMatches: number;
    averageScore: number;
    newUploadsToday: number;
    topSkills: { skill: Record<string, unknown>; count: number }[];
  }> {
    const base = this.resumes
      .createQueryBuilder('r')
      .where('r.jobId = :jobId', { jobId });

    const totalCvs = await base.clone().getCount();
    const strongMatches = await base
      .clone()
      .andWhere('r.aiScore IS NOT NULL AND r.aiScore >= :min', { min: 80 })
      .getCount();

    const avgRow = await base
      .clone()
      .select('COALESCE(AVG(r.aiScore), 0)', 'avg')
      .getRawOne<{ avg: string }>();
    const averageScore = avgRow ? Number(avgRow.avg) : 0;

    const newUploadsToday = await base
      .clone()
      .andWhere("r.createdAt >= NOW() - INTERVAL '24 hours'")
      .getCount();

    const topSkillsRawUnknown: unknown = await this.resumes.query(
      `
      SELECT
        CASE
          WHEN jsonb_typeof(skill_elem) = 'string'
            THEN jsonb_build_object('name', skill_elem #>> '{}')
          ELSE skill_elem
        END AS skill,
        COUNT(*)::int AS count
      FROM resumes r
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(r."parsedData"->'skills', '[]'::jsonb)) AS skill_elem
      WHERE r."jobId" = $1
      GROUP BY 1
      ORDER BY count DESC
      LIMIT 10
      `,
      [jobId],
    );

    const topSkillsRaw = Array.isArray(topSkillsRawUnknown)
      ? (topSkillsRawUnknown as unknown[])
      : [];

    const topSkills = topSkillsRaw
      .map((x) => x as { skill?: unknown; count?: unknown })
      .filter((x) => x && typeof x.skill === 'object' && x.skill !== null)
      .map((x) => ({
        skill: x.skill as Record<string, unknown>,
        count: typeof x.count === 'number' ? x.count : Number(x.count),
      }));

    return {
      totalCvs,
      strongMatches,
      averageScore,
      newUploadsToday,
      topSkills,
    };
  }

  async findByResumeId(resumeId: string): Promise<Resume | null> {
    return this.resumes.findOne({ where: { id: resumeId } });
  }

  async findLatestByCandidateId(candidateId: string): Promise<Resume | null> {
    return this.resumes.findOne({
      where: { candidateId },
      order: { createdAt: 'DESC' },
    });
  }

  async updateStatus(resumeId: string, status: Resume['candidateStatus']) {
    await this.resumes.update({ id: resumeId }, { candidateStatus: status });
  }

  async addNote(args: {
    resumeId: string;
    text: string;
    createdBy: string;
  }): Promise<{
    id: string;
    text: string;
    createdAt: string;
    createdBy: string;
  }> {
    const resume = await this.findByResumeId(args.resumeId);
    if (!resume) return { id: '', text: '', createdAt: '', createdBy: '' };

    const note = {
      id: randomUUID(),
      text: args.text,
      createdAt: new Date().toISOString(),
      createdBy: args.createdBy,
    };

    const existing = (resume.candidateNotes ?? []) as unknown as Array<{
      id: string;
      text: string;
      createdAt: string;
      createdBy: string;
    }>;
    const next = [...existing, note];
    await this.resumes.update({ id: args.resumeId }, { candidateNotes: next });
    return note;
  }

  async deleteNote(args: { resumeId: string; noteId: string }): Promise<void> {
    const resume = await this.findByResumeId(args.resumeId);
    if (!resume) return;
    const existing = (resume.candidateNotes ?? []) as unknown as Array<{
      id: string;
    }>;
    const next = existing.filter((n) => n.id !== args.noteId);
    await this.resumes.update({ id: args.resumeId }, { candidateNotes: next });
  }
}
