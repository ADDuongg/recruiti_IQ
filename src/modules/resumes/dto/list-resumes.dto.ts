import { IsNotEmpty, IsString } from 'class-validator';

export class ListResumesDto {
  @IsString()
  @IsNotEmpty()
  jobId: string;
}
