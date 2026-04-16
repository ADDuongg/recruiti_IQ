import { IsNotEmpty, IsString } from 'class-validator';

export class UploadResumeDto {
  @IsString()
  @IsNotEmpty()
  jobId: string;

  @IsString()
  @IsNotEmpty()
  candidateId: string;
}
