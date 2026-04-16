import { readFile } from 'node:fs/promises';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  type ConnectionOptions,
  type Job,
  Worker,
  type WorkerOptions,
} from 'bullmq';
import { EnvService } from '../../../config/env/env.service';
import { CvParserService } from '../../resumes/cv-parser.service';
import { ResumesRepository } from '../../resumes/resumes.repository';
import { BulkScreeningRepository } from '../bulk-screening.repository';
import { BulkScreeningGateway } from '../bulk-screening.gateway';
import { localFileUrlToPath } from '../utils/local-file.util';
import { BulkQueueService, type BulkParseJobData } from './bulk-queue.service';

@Injectable()
export class BulkParseWorkerService implements OnModuleInit, OnModuleDestroy {
  private worker: Worker<BulkParseJobData> | null = null;

  constructor(
    private readonly queue: BulkQueueService,
    private readonly repo: BulkScreeningRepository,
    private readonly gateway: BulkScreeningGateway,
    private readonly resumesRepo: ResumesRepository,
    private readonly cvParser: CvParserService,
    private readonly env: EnvService,
  ) {}

  onModuleInit(): void {
    const workerOptions: WorkerOptions = {
      connection: this.queue.queues.connection as unknown as ConnectionOptions,
      concurrency: Number(this.env.bulkUploadConcurrency),
    };

    this.worker = new Worker<BulkParseJobData>(
      this.queue.queues.parse.name,
      async (job: Job<BulkParseJobData>) => this.handle(job.data),
      workerOptions,
    );
  }

  private async handle(data: BulkParseJobData): Promise<void> {
    const path = localFileUrlToPath(data.fileUrl, this.env.uploadDir);
    if (!path) {
      await this.failItem(data, 'unsupported_file_url');
      return;
    }

    try {
      const item = await this.repo.findItemById(data.itemId);
      if (item && (item.status === 'parsed' || item.status === 'failed'))
        return;

      const buffer = await readFile(path);
      const rawText = await this.cvParser.extractText({
        buffer,
        fileType: data.fileType,
      });
      const parsedData = await this.cvParser.parseStructuredData(rawText);
      await this.resumesRepo.markParsed(data.resumeId, { rawText, parsedData });
      await this.repo.updateItem(data.itemId, {
        status: 'parsed',
        error: null,
        meta: { parsed: true },
      });
      const jobState = await this.repo.updateCounts({
        bulkJobId: data.bulkJobId,
        processedDelta: 1,
        successDelta: 1,
        failedDelta: 0,
        phase: 'parse',
      });
      if (jobState) {
        this.gateway.emitItem({
          bulkJobId: data.bulkJobId,
          itemId: data.itemId,
          status: 'parsed',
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
          // Mark parse done (best-effort), then auto-kick score phase exactly once.
          await this.repo.markJobCompleted(data.bulkJobId, 'parse');

          const transitioned = await this.repo.tryStartScorePhaseAfterParse(
            data.bulkJobId,
          );
          if (transitioned) {
            this.gateway.emitDone({
              bulkJobId: data.bulkJobId,
              status: 'completed',
              phase: 'parse',
            });

            // Emit initial progress for score phase so FE can switch UI immediately.
            const scoreJobState = await this.repo.findJobById(data.bulkJobId);
            if (scoreJobState) {
              this.gateway.emitProgress({
                bulkJobId: data.bulkJobId,
                status: scoreJobState.status,
                phase: scoreJobState.phase,
                total: scoreJobState.total,
                processed: scoreJobState.processed,
                successCount: scoreJobState.successCount,
                failedCount: scoreJobState.failedCount,
              });
            }

            const items = await this.repo.listItemsByJobId(data.bulkJobId);
            const toScore = items.filter(
              (i) => i.resumeId && i.status === 'parsed',
            );
            if (toScore.length > 0) {
              await this.queue.enqueueScoreJobs(
                toScore.map((it) => ({
                  bulkJobId: data.bulkJobId,
                  itemId: it._id,
                  resumeId: it.resumeId!,
                })),
              );
            } else {
              // Nothing to score, consider score phase completed immediately.
              await this.repo.markJobCompleted(data.bulkJobId, 'score');
              this.gateway.emitDone({
                bulkJobId: data.bulkJobId,
                status: 'completed',
                phase: 'score',
              });
            }
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'parse_failed';
      await this.failItem(data, msg);
    }
  }

  private async failItem(data: BulkParseJobData, error: string): Promise<void> {
    await this.resumesRepo.markFailed(data.resumeId, error);
    await this.repo.updateItem(data.itemId, { status: 'failed', error });
    const jobState = await this.repo.updateCounts({
      bulkJobId: data.bulkJobId,
      processedDelta: 1,
      successDelta: 0,
      failedDelta: 1,
      phase: 'parse',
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
        await this.repo.markJobCompleted(data.bulkJobId, 'parse');

        const transitioned = await this.repo.tryStartScorePhaseAfterParse(
          data.bulkJobId,
        );
        if (transitioned) {
          this.gateway.emitDone({
            bulkJobId: data.bulkJobId,
            status: 'completed',
            phase: 'parse',
          });

          const scoreJobState = await this.repo.findJobById(data.bulkJobId);
          if (scoreJobState) {
            this.gateway.emitProgress({
              bulkJobId: data.bulkJobId,
              status: scoreJobState.status,
              phase: scoreJobState.phase,
              total: scoreJobState.total,
              processed: scoreJobState.processed,
              successCount: scoreJobState.successCount,
              failedCount: scoreJobState.failedCount,
            });
          }

          const items = await this.repo.listItemsByJobId(data.bulkJobId);
          const toScore = items.filter(
            (i) => i.resumeId && i.status === 'parsed',
          );
          if (toScore.length > 0) {
            await this.queue.enqueueScoreJobs(
              toScore.map((it) => ({
                bulkJobId: data.bulkJobId,
                itemId: it._id,
                resumeId: it.resumeId!,
              })),
            );
          } else {
            await this.repo.markJobCompleted(data.bulkJobId, 'score');
            this.gateway.emitDone({
              bulkJobId: data.bulkJobId,
              status: 'completed',
              phase: 'score',
            });
          }
        }
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    this.worker = null;
  }
}
