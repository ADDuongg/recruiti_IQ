import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  BulkScreeningJob,
  type BulkScreeningJobPhase,
} from './entities/bulk-screening-job.entity';
import { BulkScreeningJobItem } from './entities/bulk-screening-job-item.entity';

export type BulkJobLean = {
  _id: string;
  jobId: string;
  createdBy: string;
  createdByRole: string;
  status: string;
  phase: string;
  total: number;
  processed: number;
  successCount: number;
  failedCount: number;
  startedAt?: Date;
  finishedAt?: Date;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type BulkJobItemLean = {
  _id: string;
  bulkJobId: string;
  resumeId?: string;
  originalFileName: string;
  fileUrl: string;
  status: string;
  error?: string;
  meta?: Record<string, unknown>;
  createdAt: Date;
};

@Injectable()
export class BulkScreeningRepository {
  constructor(
    @InjectRepository(BulkScreeningJob)
    private readonly jobs: Repository<BulkScreeningJob>,
    @InjectRepository(BulkScreeningJobItem)
    private readonly items: Repository<BulkScreeningJobItem>,
  ) {}

  async createJob(args: {
    jobId: string;
    createdBy: string;
    createdByRole: string;
    total: number;
  }): Promise<BulkJobLean> {
    const row = await this.jobs.save(
      this.jobs.create({
        jobId: args.jobId,
        createdBy: args.createdBy,
        createdByRole: args.createdByRole,
        total: args.total,
        status: 'queued',
        phase: 'upload',
      }),
    );
    return this.toJobLean(row);
  }

  async createItems(
    bulkJobId: string,
    args: { originalFileName: string; fileUrl: string; resumeId: string }[],
  ): Promise<BulkJobItemLean[]> {
    const rows = args.map((a) =>
      this.items.create({
        bulkJobId,
        resumeId: a.resumeId,
        originalFileName: a.originalFileName,
        fileUrl: a.fileUrl,
        status: 'queued',
      }),
    );
    const saved = await this.items.save(rows);
    return saved.map((r) => this.toItemLean(r));
  }

  async findJobById(id: string): Promise<BulkJobLean | null> {
    const row = await this.jobs.findOne({ where: { id } });
    return row ? this.toJobLean(row) : null;
  }

  async findItemById(id: string): Promise<BulkJobItemLean | null> {
    const row = await this.items.findOne({ where: { id } });
    return row ? this.toItemLean(row) : null;
  }

  async listItemsByJobId(bulkJobId: string): Promise<BulkJobItemLean[]> {
    const rows = await this.items.find({
      where: { bulkJobId },
      order: { createdAt: 'ASC' },
    });
    return rows.map((r) => this.toItemLean(r));
  }

  async markJobRunning(
    bulkJobId: string,
    phase: BulkScreeningJobPhase,
  ): Promise<void> {
    await this.jobs.update(
      { id: bulkJobId },
      {
        status: 'running',
        phase,
        startedAt: () => 'NOW()',
        error: null,
      },
    );
  }

  /**
   * Start a new phase and reset counters so progress is coherent per phase.
   * `total` is derived from items at the time the phase starts.
   */
  async startPhase(
    bulkJobId: string,
    phase: BulkScreeningJobPhase,
  ): Promise<void> {
    const total =
      phase === 'parse'
        ? await this.items.count({ where: { bulkJobId } })
        : await this.items.count({ where: { bulkJobId, status: 'parsed' } });

    await this.jobs.update(
      { id: bulkJobId },
      {
        status: 'running',
        phase,
        total,
        processed: 0,
        successCount: 0,
        failedCount: 0,
        startedAt: () => 'NOW()',
        finishedAt: null,
        error: null,
      },
    );
  }

  /**
   * Atomically transition parse -> score exactly once (idempotent under worker concurrency).
   * Returns true only for the caller that successfully transitioned the phase.
   */
  async tryStartScorePhaseAfterParse(bulkJobId: string): Promise<boolean> {
    const total = await this.items.count({
      where: { bulkJobId, status: 'parsed' },
    });

    const res = await this.jobs.update(
      { id: bulkJobId, phase: 'parse' },
      {
        status: 'running',
        phase: 'score',
        total,
        processed: 0,
        successCount: 0,
        failedCount: 0,
        startedAt: () => 'NOW()',
        finishedAt: null,
        error: null,
      },
    );

    return (res.affected ?? 0) > 0;
  }

  async markJobCompleted(
    bulkJobId: string,
    phase: BulkScreeningJobPhase,
  ): Promise<void> {
    await this.jobs.update(
      { id: bulkJobId },
      {
        status: 'completed',
        phase,
        finishedAt: () => 'NOW()',
      },
    );
  }

  async markJobFailed(
    bulkJobId: string,
    phase: BulkScreeningJobPhase,
    error: string,
  ): Promise<void> {
    await this.jobs.update(
      { id: bulkJobId },
      {
        status: 'failed',
        phase,
        error,
        finishedAt: () => 'NOW()',
      },
    );
  }

  async updateCounts(args: {
    bulkJobId: string;
    processedDelta: number;
    successDelta: number;
    failedDelta: number;
    phase: BulkScreeningJobPhase;
  }): Promise<BulkJobLean | null> {
    await this.jobs.increment(
      { id: args.bulkJobId },
      'processed',
      args.processedDelta,
    );
    await this.jobs.increment(
      { id: args.bulkJobId },
      'successCount',
      args.successDelta,
    );
    await this.jobs.increment(
      { id: args.bulkJobId },
      'failedCount',
      args.failedDelta,
    );
    await this.jobs.update({ id: args.bulkJobId }, { phase: args.phase });
    return this.findJobById(args.bulkJobId);
  }

  async updateItem(
    itemId: string,
    patch: Partial<
      Pick<BulkScreeningJobItem, 'status' | 'error' | 'resumeId' | 'meta'>
    >,
  ): Promise<void> {
    await this.items.update(
      { id: itemId },
      {
        status: patch.status,
        error: patch.error ?? null,
        resumeId: patch.resumeId ?? null,
        meta: (patch.meta ?? null) as object | null,
      },
    );
  }

  async findItemsByIds(ids: string[]): Promise<BulkJobItemLean[]> {
    const rows = await this.items.find({ where: { id: In(ids) } });
    return rows.map((r) => this.toItemLean(r));
  }

  private toJobLean(r: BulkScreeningJob): BulkJobLean {
    return {
      _id: r.id,
      jobId: r.jobId,
      createdBy: r.createdBy,
      createdByRole: r.createdByRole,
      status: r.status,
      phase: r.phase,
      total: r.total,
      processed: r.processed,
      successCount: r.successCount,
      failedCount: r.failedCount,
      startedAt: r.startedAt ?? undefined,
      finishedAt: r.finishedAt ?? undefined,
      error: r.error ?? undefined,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  private toItemLean(r: BulkScreeningJobItem): BulkJobItemLean {
    return {
      _id: r.id,
      bulkJobId: r.bulkJobId,
      resumeId: r.resumeId ?? undefined,
      originalFileName: r.originalFileName,
      fileUrl: r.fileUrl,
      status: r.status,
      error: r.error ?? undefined,
      meta: r.meta ?? undefined,
      createdAt: r.createdAt,
    };
  }
}
