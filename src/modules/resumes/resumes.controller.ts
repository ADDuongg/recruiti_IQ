import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { toLegacyRbacRole } from '../../common/utils/legacy-rbac-role.util';
import type JwtPayload from '../auth/jwt-payload.type';
import { BulkScreeningService } from '../bulk-screening/bulk-screening.service';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ResumesService } from './resumes.service';
import { UploadResumeDto } from './dto/upload-resume.dto';
import { ListResumesDto } from './dto/list-resumes.dto';
import { BulkUploadDto } from './dto/bulk-upload.dto';
import type { Request } from 'express';

type AuditContextRequest = Request & {
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
};

@Controller('resumes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ResumesController {
  constructor(
    private readonly resumesService: ResumesService,
    private readonly bulkScreeningService: BulkScreeningService,
  ) {}

  @Post('upload')
  @Permissions('candidate.edit')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  upload(
    @Req() req: AuditContextRequest,
    @Body() dto: UploadResumeDto,
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file?.buffer) {
      throw new AppError({ key: ERROR_KEYS.required, statusCode: 400 });
    }

    return this.resumesService.uploadAndParse({
      file,
      jobId: dto.jobId,
      candidateId: dto.candidateId,
      organizationId: user.organizationId,
      uploadedBy: { userId: user.sub, role: toLegacyRbacRole(user.legacyRole) },
      requestContext: {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    });
  }

  @Post('bulk-upload')
  @Permissions('ai.screen.run')
  @UseInterceptors(
    FilesInterceptor('files', 500, {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async bulkUpload(
    @Body() dto: BulkUploadDto,
    @CurrentUser() user: JwtPayload,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    if (!files?.length) {
      throw new AppError({ key: ERROR_KEYS.required, statusCode: 400 });
    }
    return this.bulkScreeningService.startBulkUpload({
      files,
      jobId: dto.jobId,
      candidateId: dto.candidateId,
      organizationId: user.organizationId,
      createdBy: { userId: user.sub, role: toLegacyRbacRole(user.legacyRole) },
    });
  }

  @Get()
  @Permissions('candidate.view')
  list(@Query() query: ListResumesDto, @CurrentUser() user: JwtPayload) {
    return this.resumesService.listByJobId(query.jobId, user.organizationId);
  }
}
