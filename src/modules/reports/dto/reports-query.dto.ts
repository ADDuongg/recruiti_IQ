import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

/** GET /reports/funnel */
export class FunnelReportQueryDto {
  @IsString()
  @IsNotEmpty()
  jobId: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

/** GET /reports/score-distribution, /reports/skills-frequency */
export class JobScopedReportQueryDto {
  @IsString()
  @IsNotEmpty()
  jobId: string;
}

/** GET /reports/time-saved */
export class TimeSavedReportQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
