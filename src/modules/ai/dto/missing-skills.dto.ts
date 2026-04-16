import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class MissingSkillsDto {
  @IsUUID('4')
  resumeId: string;

  @IsString()
  @IsNotEmpty()
  jobId: string;

  /** Dùng khi chưa có bản ghi jobs (hoặc override requirements). */
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  jobDescription?: string;
}
