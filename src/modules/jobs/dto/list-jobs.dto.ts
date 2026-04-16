import { IsIn, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class ListJobsDto {
  @IsOptional()
  @IsIn(['open', 'closed', 'draft'])
  status?: 'open' | 'closed' | 'draft';

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  pageSize?: number = 20;
}
