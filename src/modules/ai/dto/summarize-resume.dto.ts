import { IsIn, IsUUID } from 'class-validator';

export class SummarizeResumeDto {
  @IsUUID('4')
  resumeId: string;

  @IsIn(['vi', 'en'])
  language: 'vi' | 'en';
}
