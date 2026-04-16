import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiReport } from '../ai/entities/ai-report.entity';
import { JobsModule } from '../jobs/jobs.module';
import { Resume } from '../resumes/entities/resume.entity';
import { CandidatesController } from './candidates.controller';
import { CandidatesRepository } from './candidates.repository';
import { CandidatesService } from './candidates.service';

@Module({
  imports: [TypeOrmModule.forFeature([Resume, AiReport]), JobsModule],
  controllers: [CandidatesController],
  providers: [CandidatesRepository, CandidatesService],
})
export class CandidatesModule {}
