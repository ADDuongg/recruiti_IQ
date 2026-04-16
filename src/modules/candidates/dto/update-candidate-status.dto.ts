import { IsIn } from 'class-validator';

export class UpdateCandidateStatusDto {
  @IsIn(['new', 'reviewing', 'shortlisted', 'rejected', 'hired'])
  status: 'new' | 'reviewing' | 'shortlisted' | 'rejected' | 'hired';
}
