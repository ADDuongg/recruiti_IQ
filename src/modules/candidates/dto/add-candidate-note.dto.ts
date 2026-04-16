import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AddCandidateNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text: string;
}
