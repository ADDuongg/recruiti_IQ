import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CandidatesService } from './candidates.service';
import { ListCandidatesDto } from './dto/list-candidates.dto';
import { UpdateCandidateStatusDto } from './dto/update-candidate-status.dto';
import { AddCandidateNoteDto } from './dto/add-candidate-note.dto';
import CurrentUser from '../../common/decorators/current-user.decorator';
import type JwtPayload from '../auth/jwt-payload.type';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';

@Controller('candidates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CandidatesController {
  constructor(private readonly candidatesService: CandidatesService) {}

  @Get()
  @Permissions('candidate.view')
  list(@Query() query: ListCandidatesDto, @CurrentUser() user: JwtPayload) {
    return this.candidatesService.list(query, user.organizationId);
  }

  @Get('metrics')
  @Permissions('candidate.view')
  metrics(@Query('jobId') jobId: string, @CurrentUser() user: JwtPayload) {
    return this.candidatesService.metrics(jobId, user.organizationId);
  }

  @Get(':id')
  @Permissions('candidate.view')
  detail(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.candidatesService.detail(id, user.organizationId);
  }

  @Patch(':id/status')
  @Permissions('candidate.edit')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateCandidateStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.candidatesService.updateStatus(id, dto, user.organizationId);
  }

  @Post(':id/notes')
  @Permissions('candidate.note.create')
  addNote(
    @Param('id') id: string,
    @Body() dto: AddCandidateNoteDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.candidatesService.addNote(id, dto, {
      userId: user.sub,
      organizationId: user.organizationId,
    });
  }

  @Delete(':id/notes/:noteId')
  @Permissions('candidate.note.create')
  deleteNote(
    @Param('id') id: string,
    @Param('noteId') noteId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.candidatesService.deleteNote(id, noteId, user.organizationId);
  }
}
