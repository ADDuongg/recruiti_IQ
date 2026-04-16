import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EnvService } from '../../../config/env/env.service';
import { AiProviderService } from '../../ai/ai-provider.service';
import { AiScoringService } from '../../ai/ai-scoring.service';
import { AiReport } from '../../ai/entities/ai-report.entity';
import { JobsRepository } from '../../jobs/jobs.repository';
import { Resume } from '../../resumes/entities/resume.entity';
import { ResumesRepository } from '../../resumes/resumes.repository';
import { BulkScreeningGateway } from '../bulk-screening.gateway';
import { BulkScreeningRepository } from '../bulk-screening.repository';
import { BulkQueueService, type BulkScoreJobData } from './bulk-queue.service';

@Injectable()
export class BulkScoreWorkerService implements OnModuleInit, OnModuleDestroy {
  private worker: Worker<BulkScoreJobData> | null = null;

  constructor(
    private readonly queue: BulkQueueService,
    private readonly repo: BulkScreeningRepository,
    private readonly gateway: BulkScreeningGateway,
    private readonly resumesRepo: ResumesRepository,
    private readonly jobsRepo: JobsRepository,
    private readonly aiScoring: AiScoringService,
    private readonly aiProvider: AiProviderService,
    private readonly env: EnvService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<BulkScoreJobData>(
      this.queue.queues.score.name,
      async (job) => this.handle(job.data),
      {
        connection: this.queue.queues.connection,
        concurrency: this.env.bulkUploadConcurrency,
      },
    );
  }

  private async handle(data: BulkScoreJobData): Promise<void> {
    try {
      const item = await this.repo.findItemById(data.itemId);
      if (item && (item.status === 'scored' || item.status === 'failed'))
        return;

      const resume = await this.resumesRepo.findById(data.resumeId);
      if (
        !resume ||
        resume.parseStatus !== 'parsed' ||
        !resume.rawText?.trim()
      ) {
        await this.failItem(data, 'resume_not_parsed');
        return;
      }

      const job = await this.jobsRepo.findById(resume.jobId);
      const jobDescription =
        (data.jobDescription?.trim() ? data.jobDescription.trim() : null) ??
        job?.description ??
        null;
      if (!jobDescription) {
        await this.failItem(data, 'missing_job_description');
        return;
      }

      const outcome = await this.aiScoring.scoreResume(
        resume.rawText,
        jobDescription,
      );

      await this.dataSource.transaction(async (manager) => {
        const report = manager.create(AiReport, {
          resumeId: resume._id,
          jobId: resume.jobId,
          candidateId: resume.candidateId,
          reportType: 'scoring',
          result: {
            score: outcome.score,
            breakdown: outcome.breakdown,
            summary: outcome.summary,
            parseFailed: outcome.parseFailed ?? false,
          },
          provider: this.aiProvider.providerLabel,
          model: this.aiProvider.modelLabel,
          status: outcome.parseFailed ? 'failed' : 'completed',
        });
        await manager.save(report);
        await manager.update(
          Resume,
          { id: resume._id },
          {
            aiScore: outcome.score,
            scoreBreakdown: outcome.breakdown as object,
            aiScoreSummary: outcome.summary,
          },
        );
      });

      await this.repo.updateItem(data.itemId, {
        status: 'scored',
        error: null,
        meta: { scored: true, score: outcome.score },
      });
      const jobState = await this.repo.updateCounts({
        bulkJobId: data.bulkJobId,
        processedDelta: 1,
        successDelta: 1,
        failedDelta: 0,
        phase: 'score',
      });
      if (jobState) {
        this.gateway.emitItem({
          bulkJobId: data.bulkJobId,
          itemId: data.itemId,
          status: 'scored',
          resumeId: data.resumeId,
        });
        this.gateway.emitProgress({
          bulkJobId: data.bulkJobId,
          status: jobState.status,
          phase: jobState.phase,
          total: jobState.total,
          processed: jobState.processed,
          successCount: jobState.successCount,
          failedCount: jobState.failedCount,
        });

        if (jobState.processed >= jobState.total) {
          await this.repo.markJobCompleted(data.bulkJobId, 'score');
          this.gateway.emitDone({
            bulkJobId: data.bulkJobId,
            status: 'completed',
            phase: 'score',
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'score_failed';
      await this.failItem(data, msg);
    }
  }

  private async failItem(data: BulkScoreJobData, error: string): Promise<void> {
    await this.repo.updateItem(data.itemId, { status: 'failed', error });
    const jobState = await this.repo.updateCounts({
      bulkJobId: data.bulkJobId,
      processedDelta: 1,
      successDelta: 0,
      failedDelta: 1,
      phase: 'score',
    });
    if (jobState) {
      this.gateway.emitItem({
        bulkJobId: data.bulkJobId,
        itemId: data.itemId,
        status: 'failed',
        resumeId: data.resumeId,
        error,
      });
      this.gateway.emitProgress({
        bulkJobId: data.bulkJobId,
        status: jobState.status,
        phase: jobState.phase,
        total: jobState.total,
        processed: jobState.processed,
        successCount: jobState.successCount,
        failedCount: jobState.failedCount,
      });

      if (jobState.processed >= jobState.total) {
        await this.repo.markJobCompleted(data.bulkJobId, 'score');
        this.gateway.emitDone({
          bulkJobId: data.bulkJobId,
          status: 'completed',
          phase: 'score',
        });
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    this.worker = null;
  }
}
