import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class InterviewQuestionsDto {
  @IsUUID('4')
  resumeId: string;

  @IsString()
  @IsNotEmpty()
  jobId: string;

  @IsIn(['vi', 'en'])
  language: 'vi' | 'en';

  /** Dùng khi chưa có bản ghi jobs (hoặc override JD). */
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  jobDescription?: string;
}
