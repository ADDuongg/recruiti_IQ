import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiReport } from '../ai/entities/ai-report.entity';
import { Job } from '../jobs/entities/job.entity';
import { Resume } from '../resumes/entities/resume.entity';

const FUNNEL_STATUSES = [
  'new',
  'reviewing',
  'shortlisted',
  'rejected',
  'hired',
] as const;

const SCORE_BUCKET_LABELS = [
  '0-20',
  '21-40',
  '41-60',
  '61-80',
  '81-100',
] as const;

export type FunnelCounts = Record<(typeof FUNNEL_STATUSES)[number], number>;

@Injectable()
export class ReportsRepository {
  constructor(
    @InjectRepository(Resume)
    private readonly resumes: Repository<Resume>,
    @InjectRepository(AiReport)
    private readonly aiReports: Repository<AiReport>,
  ) {}

  async getFunnel(args: {
    jobId: string;
    from?: Date;
    to?: Date;
  }): Promise<FunnelCounts> {
    const qb = this.resumes
      .createQueryBuilder('r')
      .select('r.candidateStatus', 'status')
      .addSelect('COUNT(*)', 'cnt')
      .where('r.jobId = :jobId', { jobId: args.jobId })
      .groupBy('r.candidateStatus');

    if (args.from) {
      qb.andWhere('r.createdAt >= :from', { from: args.from });
    }
    if (args.to) {
      qb.andWhere('r.createdAt <= :to', { to: args.to });
    }

    const rows = await qb.getRawMany<{ status: string; cnt: string }>();
    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(row.status, Number(row.cnt));
    }

    const out: FunnelCounts = {
      new: 0,
      reviewing: 0,
      shortlisted: 0,
      rejected: 0,
      hired: 0,
    };
    for (const s of FUNNEL_STATUSES) {
      out[s] = map.get(s) ?? 0;
    }
    return out;
  }

  async getScoreDistribution(
    jobId: string,
  ): Promise<{ range: (typeof SCORE_BUCKET_LABELS)[number]; count: number }[]> {
    const rowsUnknown: unknown = await this.resumes.query(
      `
      SELECT
        CASE
          WHEN COALESCE(r."aiScore", 0) BETWEEN 0 AND 20 THEN '0-20'
          WHEN COALESCE(r."aiScore", 0) BETWEEN 21 AND 40 THEN '21-40'
          WHEN COALESCE(r."aiScore", 0) BETWEEN 41 AND 60 THEN '41-60'
          WHEN COALESCE(r."aiScore", 0) BETWEEN 61 AND 80 THEN '61-80'
          ELSE '81-100'
        END AS range,
        COUNT(*)::int AS count
      FROM resumes r
      WHERE r."jobId" = $1
      GROUP BY 1
      `,
      [jobId],
    );

    const map = new Map<string, number>();
    const rows = Array.isArray(rowsUnknown)
      ? (rowsUnknown as { range: string; count: number }[])
      : [];
    for (const row of rows) {
      map.set(row.range, row.count);
    }

    return SCORE_BUCKET_LABELS.map((range) => ({
      range,
      count: map.get(range) ?? 0,
    }));
  }

  async getSkillsFrequency(
    jobId: string,
    limit: number,
  ): Promise<{ skill: string; count: number }[]> {
    const rowsUnknown: unknown = await this.resumes.query(
      `
      SELECT skill, COUNT(*)::int AS count
      FROM resumes r
      CROSS JOIN LATERAL unnest(COALESCE(r."candidateSkills", ARRAY[]::text[])) AS skill
      WHERE r."jobId" = $1
        AND skill IS NOT NULL
        AND trim(skill) <> ''
      GROUP BY skill
      ORDER BY count DESC, skill ASC
      LIMIT $2
      `,
      [jobId, limit],
    );

    const rows = Array.isArray(rowsUnknown)
      ? (rowsUnknown as { skill: string; count: number }[])
      : [];
    return rows.map((r) => ({
      skill: r.skill,
      count: typeof r.count === 'number' ? r.count : Number(r.count),
    }));
  }

  async countCompletedAiReports(args: {
    from: Date;
    to: Date;
    organizationId: string;
  }): Promise<number> {
    return this.aiReports
      .createQueryBuilder('ar')
      .innerJoin(Job, 'j', 'j.id = ar.jobId')
      .where('j.organizationId = :oid', { oid: args.organizationId })
      .andWhere('ar.status = :st', { st: 'completed' })
      .andWhere('ar.createdAt BETWEEN :from AND :to', {
        from: args.from,
        to: args.to,
      })
      .getCount();
  }
}
