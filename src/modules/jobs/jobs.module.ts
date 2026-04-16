import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Resume } from '../resumes/entities/resume.entity';
import { Job } from './entities/job.entity';
import { JobAccessService } from './job-access.service';
import { JobsController } from './jobs.controller';
import { JobsRepository } from './jobs.repository';
import { JobsService } from './jobs.service';

@Module({
  imports: [TypeOrmModule.forFeature([Job, Resume])],
  controllers: [JobsController],
  providers: [JobsRepository, JobsService, JobAccessService],
  exports: [JobsRepository, JobsService, JobAccessService],
})
export class JobsModule {}
