import { HttpStatus, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import RBACRole from '../../common/enums/rbac-role.enum';
import { JobsRepository } from './jobs.repository';
import type { CreateJobDto } from './dto/create-job.dto';
import type { UpdateJobDto } from './dto/update-job.dto';
import type { ListJobsDto } from './dto/list-jobs.dto';

@Injectable()
export class JobsService {
  constructor(private readonly repo: JobsRepository) {}

  list(dto: ListJobsDto, organizationId: string) {
    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 20;
    return this.repo.list({
      organizationId,
      status: dto.status,
      page,
      pageSize,
    });
  }

  async getById(id: string, organizationId: string) {
    const job = await this.repo.findByIdForOrganization(id, organizationId);
    if (!job) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    const candidateCount = await this.repo.countResumesForJob(id);
    return { ...job, candidateCount };
  }

  async create(
    dto: CreateJobDto,
    actor: { userId: string; role: RBACRole; organizationId: string },
  ) {
    this.assertCanMutate(actor.role);
    const id = dto.id?.trim() || randomUUID();
    await this.repo.create({
      id,
      title: dto.title,
      description: dto.description,
      requiredSkills: dto.requiredSkills ?? [],
      experienceYears: dto.experienceYears ?? null,
      level: dto.level ?? null,
      organizationId: actor.organizationId,
      createdBy: actor.userId,
      status: dto.status ?? 'open',
    });
    return this.getById(id, actor.organizationId);
  }

  async update(
    id: string,
    dto: UpdateJobDto,
    actor: { role: RBACRole; organizationId: string },
  ) {
    this.assertCanMutate(actor.role);
    const existing = await this.repo.findByIdForOrganization(
      id,
      actor.organizationId,
    );
    if (!existing) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    const patch: Parameters<JobsRepository['update']>[1] = {};
    if (dto.title !== undefined) patch.title = dto.title;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.requiredSkills !== undefined)
      patch.requiredSkills = dto.requiredSkills;
    if (dto.experienceYears !== undefined)
      patch.experienceYears = dto.experienceYears;
    if (dto.level !== undefined) patch.level = dto.level;
    if (dto.status !== undefined) patch.status = dto.status;
    await this.repo.update(id, patch);
    return this.getById(id, actor.organizationId);
  }

  async remove(id: string, actor: { role: RBACRole; organizationId: string }) {
    this.assertCanMutate(actor.role);
    const existing = await this.repo.findByIdForOrganization(
      id,
      actor.organizationId,
    );
    if (!existing) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    const resumeCount = await this.repo.countResumesForJob(id);
    if (resumeCount > 0) {
      throw new AppError({
        key: ERROR_KEYS.conflict,
        statusCode: HttpStatus.CONFLICT,
        publicMessage:
          'Không thể xóa job đang có CV/resume. Xóa hoặc chuyển CV sang job khác trước.',
      });
    }
    await this.repo.delete(id);
    return { success: true };
  }

  private assertCanMutate(role: RBACRole) {
    if (role === RBACRole.VIEWER) {
      throw new AppError({
        key: ERROR_KEYS.forbidden,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }
  }
}
