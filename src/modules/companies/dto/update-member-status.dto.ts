import { IsIn } from 'class-validator';

export class UpdateMemberStatusDto {
  @IsIn(['active', 'inactive'])
  status: 'active' | 'inactive';
}
