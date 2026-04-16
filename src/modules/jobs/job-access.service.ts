import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import { JobsRepository } from './jobs.repository';

/**
 * Đảm bảo jobId thuộc organization hiện tại (JWT). Cross-tenant → 404.
 */
@Injectable()
export class JobAccessService {
  constructor(private readonly jobs: JobsRepository) {}

  async assertJobInOrganization(
    jobId: string,
    organizationId: string,
  ): Promise<void> {
    const ok = await this.jobs.existsInOrganization(jobId, organizationId);
    if (!ok) {
      throw new AppError({
        key: ERROR_KEYS.not_found,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
  }
}
