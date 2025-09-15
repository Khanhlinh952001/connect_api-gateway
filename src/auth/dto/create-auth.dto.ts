import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateAuthDto {}

export class LoginAuthDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'strongPass123' })
  @IsString()
  @MinLength(6)
  password: string;
}

export class RegisterAuthDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'strongPass123' })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiProperty({ example: 'en' })
  @IsString()
  @IsNotEmpty()
  language: string;

  @ApiProperty({ example: 'John Doe' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'John' })
  @IsString()
  @IsNotEmpty()
  name_en: string;

  @ApiProperty({ example: '+84123456789' })
  @IsString()
  @IsNotEmpty()
  phone: string;
}

export class RefreshTokenDto {
  @ApiProperty({ example: 'refresh.token.jwt' })
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class VerifyTokenDto {
  @ApiProperty({ example: 'verification.token.jwt' })
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'reset.token.jwt' })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({ example: 'newStrongPass123' })
  @IsString()
  @MinLength(6)
  newPassword: string;
}

export class LogoutDto {
  @ApiProperty({ example: 'access.or.refresh.token.jwt' })
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class ResetTokenDto {
  @ApiProperty({ example: 'refresh.token.jwt' })
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;
}

export class ChangePasswordDto {
  @ApiProperty({ example: 1 })
  @IsNumber()
  @IsNotEmpty()
  user_id: number;
  @ApiProperty({ example: 'oldPass123' })
  @IsString()
  @MinLength(6)
  oldPassword: string;

  @ApiProperty({ example: 'newStrongPass123' })
  @IsString()
  @MinLength(6)
  newPassword: string;
}
