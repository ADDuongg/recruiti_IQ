import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Resume } from '../resumes/entities/resume.entity';
import { Job } from './entities/job.entity';

export type JobLean = {
  _id: string;
  title: string;
  description: string;
  requiredSkills: string[];
  experienceYears: number | null;
  level: string | null;
  companyId: string | null;
  organizationId: string | null;
  createdBy: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class JobsRepository {
  constructor(
    @InjectRepository(Job)
    private readonly repo: Repository<Job>,
    @InjectRepository(Resume)
    private readonly resumes: Repository<Resume>,
  ) {}

  async findById(id: string): Promise<JobLean | null> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? this.toLean(row) : null;
  }

  async findByIdForOrganization(
    id: string,
    organizationId: string,
  ): Promise<JobLean | null> {
    const row = await this.repo.findOne({ where: { id, organizationId } });
    return row ? this.toLean(row) : null;
  }

  async existsInOrganization(
    jobId: string,
    organizationId: string,
  ): Promise<boolean> {
    const n = await this.repo.count({ where: { id: jobId, organizationId } });
    return n > 0;
  }

  async list(args: {
    organizationId: string;
    status?: string;
    page: number;
    pageSize: number;
  }): Promise<{
    items: (JobLean & { candidateCount: number })[];
    total: number;
  }> {
    const qb = this.repo
      .createQueryBuilder('j')
      .where('j.organizationId = :organizationId', {
        organizationId: args.organizationId,
      });
    if (args.status?.trim()) {
      qb.andWhere('j.status = :status', { status: args.status.trim() });
    }
    qb.orderBy('j.updatedAt', 'DESC');
    const skip = (args.page - 1) * args.pageSize;
    const [rows, total] = await qb
      .skip(skip)
      .take(args.pageSize)
      .getManyAndCount();

    if (rows.length === 0) {
      return { items: [], total };
    }

    const ids = rows.map((r) => r.id);
    const rawCounts = await this.resumes
      .createQueryBuilder('r')
      .select('r.jobId', 'jobId')
      .addSelect('COUNT(*)', 'cnt')
      .where('r.jobId IN (:...ids)', { ids })
      .groupBy('r.jobId')
      .getRawMany<{ jobId: string; cnt: string }>();

    const countMap = new Map<string, number>();
    for (const row of rawCounts) {
      countMap.set(row.jobId, Number(row.cnt));
    }

    const items = rows.map((j) => ({
      ...this.toLean(j),
      candidateCount: countMap.get(j.id) ?? 0,
    }));

    return { items, total };
  }

  async create(data: {
    id: string;
    title: string;
    description: string;
    requiredSkills: string[];
    experienceYears: number | null;
    level: string | null;
    organizationId: string;
    createdBy: string;
    status: string;
  }): Promise<JobLean> {
    const row = await this.repo.save(
      this.repo.create({
        id: data.id,
        title: data.title,
        description: data.description,
        requiredSkills: data.requiredSkills,
        experienceYears: data.experienceYears,
        level: data.level,
        companyId: null,
        organizationId: data.organizationId,
        createdBy: data.createdBy,
        status: data.status,
      }),
    );
    return this.toLean(row);
  }

  async update(
    id: string,
    patch: Partial<{
      title: string;
      description: string;
      requiredSkills: string[];
      experienceYears: number | null;
      level: string | null;
      status: string;
    }>,
  ): Promise<void> {
    await this.repo.update({ id }, patch);
  }

  async delete(id: string): Promise<void> {
    await this.repo.delete({ id });
  }

  async countResumesForJob(jobId: string): Promise<number> {
    return this.resumes.count({ where: { jobId } });
  }

  private toLean(j: Job): JobLean {
    return {
      _id: j.id,
      title: j.title,
      description: j.description,
      requiredSkills: j.requiredSkills ?? [],
      experienceYears: j.experienceYears ?? null,
      level: j.level ?? null,
      companyId: j.companyId ?? null,
      organizationId: j.organizationId ?? null,
      createdBy: j.createdBy ?? null,
      status: j.status,
      createdAt: j.createdAt,
      updatedAt: j.updatedAt,
    };
  }
}
