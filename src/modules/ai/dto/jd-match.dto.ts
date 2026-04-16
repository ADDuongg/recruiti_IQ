import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class JdMatchDto {
  @IsString()
  @IsNotEmpty()
  jobId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20_000)
  jobDescription: string;
}
