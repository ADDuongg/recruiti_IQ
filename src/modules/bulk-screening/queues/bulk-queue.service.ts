import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { EnvService } from '../../../config/env/env.service';

export type BulkParseJobData = {
  bulkJobId: string;
  itemId: string;
  resumeId: string;
  fileUrl: string;
  fileType: string;
};

export type BulkScoreJobData = {
  bulkJobId: string;
  itemId: string;
  resumeId: string;
  jobDescription?: string;
};

export type BulkQueues = {
  parse: Queue<BulkParseJobData>;
  score: Queue<BulkScoreJobData>;
  connection: IORedis;
};

@Injectable()
export class BulkQueueService implements OnModuleDestroy {
  private readonly connection: IORedis;
  private readonly parseQueue: Queue<BulkParseJobData>;
  private readonly scoreQueue: Queue<BulkScoreJobData>;

  constructor(private readonly env: EnvService) {
    this.connection = new IORedis(this.env.redisUrl, {
      maxRetriesPerRequest: null,
    });
    this.parseQueue = new Queue('bulk-parse', { connection: this.connection });
    this.scoreQueue = new Queue('bulk-score', { connection: this.connection });
  }

  async enqueueParseJobs(data: BulkParseJobData[]): Promise<void> {
    await this.parseQueue.addBulk(
      data.map((d) => ({
        name: 'parse',
        data: d,
        opts: { removeOnComplete: true, removeOnFail: false, attempts: 1 },
      })),
    );
  }

  async enqueueScoreJobs(data: BulkScoreJobData[]): Promise<void> {
    await this.scoreQueue.addBulk(
      data.map((d) => ({
        name: 'score',
        data: d,
        opts: { removeOnComplete: true, removeOnFail: false, attempts: 1 },
      })),
    );
  }

  get queues(): BulkQueues {
    return {
      parse: this.parseQueue,
      score: this.scoreQueue,
      connection: this.connection,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.parseQueue.close(),
      this.scoreQueue.close(),
      this.connection.quit(),
    ]);
  }
}
