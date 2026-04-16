import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class BulkScoreDto {
  @IsOptional()
  @IsUUID('4')
  bulkJobId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  jobId?: string;

  /** Dùng khi chưa có bản ghi jobs (hoặc override JD). */
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  jobDescription?: string;
}
