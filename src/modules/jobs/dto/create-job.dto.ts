import {
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateJobDto {
  /**
   * Id job (opaque, khớp `resumes.jobId`). Nếu bỏ trống BE tự sinh UUID.
   */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  experienceYears?: number;

  @IsOptional()
  @IsIn(['junior', 'mid', 'senior'])
  level?: 'junior' | 'mid' | 'senior';

  @IsOptional()
  @IsIn(['open', 'closed', 'draft'])
  status?: 'open' | 'closed' | 'draft';
}
