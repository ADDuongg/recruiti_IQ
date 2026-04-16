import { Module, forwardRef } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LocalUploadService } from '../../common/services/local-upload.service';
import { CloudinaryService } from '../../common/services/cloudinary.service';
import { EnvService } from '../../config/env/env.service';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { ResumesModule } from '../resumes/resumes.module';
import { AiModule } from '../ai/ai.module';
import { JobsModule } from '../jobs/jobs.module';
import { BulkScreeningController } from './bulk-screening.controller';
import { BulkScreeningGateway } from './bulk-screening.gateway';
import { BulkScreeningRepository } from './bulk-screening.repository';
import { BulkScreeningService } from './bulk-screening.service';
import { BulkScreeningJob } from './entities/bulk-screening-job.entity';
import { BulkScreeningJobItem } from './entities/bulk-screening-job-item.entity';
import { BulkQueueService } from './queues/bulk-queue.service';
import { BulkParseWorkerService } from './queues/bulk-parse.worker';
import { BulkScoreWorkerService } from './queues/bulk-score.worker';

@Module({
  imports: [
    TypeOrmModule.forFeature([BulkScreeningJob, BulkScreeningJobItem]),
    JwtModule.registerAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        secret: env.jwtSecret,
      }),
    }),
    JobsModule,
    AuditLogModule,
    forwardRef(() => ResumesModule),
    forwardRef(() => AiModule),
  ],
  controllers: [BulkScreeningController],
  providers: [
    BulkScreeningRepository,
    BulkScreeningGateway,
    BulkScreeningService,
    BulkQueueService,
    LocalUploadService,
    CloudinaryService,
    BulkParseWorkerService,
    BulkScoreWorkerService,
  ],
  exports: [
    BulkScreeningRepository,
    BulkQueueService,
    BulkScreeningGateway,
    BulkScreeningService,
  ],
})
export class BulkScreeningModule {}
