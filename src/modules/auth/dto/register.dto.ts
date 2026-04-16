import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  /** Tên workspace / organization khi đăng ký (B2B SaaS). */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  workspaceName?: string;
}
