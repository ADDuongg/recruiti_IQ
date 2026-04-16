import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { toLegacyRbacRole } from '../../common/utils/legacy-rbac-role.util';
import type JwtPayload from '../auth/jwt-payload.type';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { AiInterviewRunService } from './ai-interview-run.service';
import { AiBulkScoreRunService } from './ai-bulk-score-run.service';
import { AiMissingSkillsRunService } from './ai-missing-skills-run.service';
import { AiScoreRunService } from './ai-score-run.service';
import { AiJdMatchRunService } from './ai-jd-match-run.service';
import { AiSummaryRunService } from './ai-summary-run.service';
import { ScoreResumeDto } from './dto/score-resume.dto';
import { JdMatchDto } from './dto/jd-match.dto';
import { SummarizeResumeDto } from './dto/summarize-resume.dto';
import { InterviewQuestionsDto } from './dto/interview-questions.dto';
import { MissingSkillsDto } from './dto/missing-skills.dto';
import { BulkScoreDto } from './dto/bulk-score.dto';
import type { Request } from 'express';

type AuditContextRequest = Request & {
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
};

@Controller('ai')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AiController {
  constructor(
    private readonly aiScoreRunService: AiScoreRunService,
    private readonly aiSummaryRunService: AiSummaryRunService,
    private readonly aiJdMatchRunService: AiJdMatchRunService,
    private readonly aiInterviewRunService: AiInterviewRunService,
    private readonly aiMissingSkillsRunService: AiMissingSkillsRunService,
    private readonly aiBulkScoreRunService: AiBulkScoreRunService,
  ) {}

  @Post('score')
  @Permissions('ai.screen.run')
  score(
    @Req() req: AuditContextRequest,
    @Body() dto: ScoreResumeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiScoreRunService.run(
      dto,
      {
        userId: user.sub,
        role: toLegacyRbacRole(user.legacyRole),
        organizationId: user.organizationId,
      },
      {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    );
  }

  @Post('summary')
  @Permissions('ai.screen.run')
  summary(
    @Req() req: AuditContextRequest,
    @Body() dto: SummarizeResumeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiSummaryRunService.run(
      dto,
      {
        userId: user.sub,
        role: toLegacyRbacRole(user.legacyRole),
        organizationId: user.organizationId,
      },
      {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    );
  }

  @Post('jd-match')
  @Permissions('ai.screen.run')
  jdMatch(
    @Req() req: AuditContextRequest,
    @Body() dto: JdMatchDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiJdMatchRunService.run(
      dto,
      {
        userId: user.sub,
        role: toLegacyRbacRole(user.legacyRole),
        organizationId: user.organizationId,
      },
      {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    );
  }

  @Post('interview-questions')
  @Permissions('ai.screen.run')
  interviewQuestions(
    @Req() req: AuditContextRequest,
    @Body() dto: InterviewQuestionsDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiInterviewRunService.run(
      dto,
      {
        userId: user.sub,
        role: toLegacyRbacRole(user.legacyRole),
        organizationId: user.organizationId,
      },
      {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    );
  }

  @Post('missing-skills')
  @Permissions('ai.screen.run')
  missingSkills(
    @Req() req: AuditContextRequest,
    @Body() dto: MissingSkillsDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiMissingSkillsRunService.run(
      dto,
      {
        userId: user.sub,
        role: toLegacyRbacRole(user.legacyRole),
        organizationId: user.organizationId,
      },
      {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    );
  }

  @Post('bulk-score')
  @Permissions('ai.screen.run')
  bulkScore(
    @Req() req: AuditContextRequest,
    @Body() dto: BulkScoreDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiBulkScoreRunService.run(
      dto,
      {
        userId: user.sub,
        role: toLegacyRbacRole(user.legacyRole),
        organizationId: user.organizationId,
      },
      {
        httpMethod: req.method,
        requestPath: req.path,
        ipAddress: req.ipAddress,
        userAgent: req.userAgent,
        requestId: req.requestId,
      },
    );
  }
}
