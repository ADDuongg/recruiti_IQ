import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CloudinaryService } from '../../common/services/cloudinary.service';
import { LocalUploadService } from '../../common/services/local-upload.service';
import { AiModule } from '../ai/ai.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { BulkScreeningModule } from '../bulk-screening/bulk-screening.module';
import { JobsModule } from '../jobs/jobs.module';
import { Resume } from './entities/resume.entity';
import { CvParserService } from './cv-parser.service';
import { ResumesController } from './resumes.controller';
import { ResumesRepository } from './resumes.repository';
import { ResumesService } from './resumes.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Resume]),
    JobsModule,
    forwardRef(() => AiModule),
    forwardRef(() => BulkScreeningModule),
    AuditLogModule,
  ],
  controllers: [ResumesController],
  providers: [
    ResumesService,
    ResumesRepository,
    CvParserService,
    CloudinaryService,
    LocalUploadService,
  ],
  exports: [ResumesRepository, CvParserService],
})
export class ResumesModule {}
