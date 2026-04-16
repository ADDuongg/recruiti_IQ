import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class BulkUploadDto {
  @IsString()
  @IsNotEmpty()
  jobId: string;

  /** Optional: attach same candidateId to all resumes (usually you want auto-generated). */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  candidateId?: string;
}
