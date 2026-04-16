import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { BulkScreeningModule } from '../bulk-screening/bulk-screening.module';
import { JobsModule } from '../jobs/jobs.module';
import { ResumesModule } from '../resumes/resumes.module';
import { AiReport } from './entities/ai-report.entity';
import { AiController } from './ai.controller';
import { AiBulkScoreRunService } from './ai-bulk-score-run.service';
import { AiInterviewRunService } from './ai-interview-run.service';
import { AiInterviewService } from './ai-interview.service';
import { AiJdMatchRunService } from './ai-jd-match-run.service';
import { AiJdMatchingService } from './ai-jd-matching.service';
import { AiMissingSkillsRunService } from './ai-missing-skills-run.service';
import { AiMissingSkillsService } from './ai-missing-skills.service';
import { AiProviderService } from './ai-provider.service';
import { AiScoreRunService } from './ai-score-run.service';
import { AiScoringService } from './ai-scoring.service';
import { AiSummaryRunService } from './ai-summary-run.service';
import { AiSummaryService } from './ai-summary.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AiReport]),
    JobsModule,
    forwardRef(() => ResumesModule),
    forwardRef(() => BulkScreeningModule),
    AuditLogModule,
  ],
  controllers: [AiController],
  providers: [
    AiProviderService,
    AiScoringService,
    AiScoreRunService,
    AiSummaryService,
    AiSummaryRunService,
    AiJdMatchingService,
    AiJdMatchRunService,
    AiInterviewService,
    AiInterviewRunService,
    AiMissingSkillsService,
    AiMissingSkillsRunService,
    AiBulkScoreRunService,
  ],
  exports: [AiProviderService, AiScoringService],
})
export class AiModule {}
