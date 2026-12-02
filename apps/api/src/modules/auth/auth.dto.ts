import { IsNotEmpty, IsOptional, IsString, Length, Matches } from 'class-validator';

const PHONE_RE = /^1[3-9]\d{9}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;

export class SendSmsDto {
  @Matches(PHONE_RE, { message: '手机号格式不正确' })
  phone!: string;

  @IsOptional()
  @IsString()
  purpose?: 'register' | 'reset';
}

export class RegisterDto {
  @Matches(PHONE_RE, { message: '手机号格式不正确' })
  phone!: string;

  @Length(6, 6, { message: '验证码为 6 位数字' })
  code!: string;

  @Matches(PASSWORD_RE, { message: '密码至少 8 位，需包含字母和数字' })
  password!: string;

  @IsOptional()
  @IsString()
  @Length(1, 30)
  nickname?: string;
}

export class LoginDto {
  @Matches(PHONE_RE, { message: '手机号格式不正确' })
  phone!: string;

  @IsNotEmpty({ message: '请输入密码' })
  password!: string;
}

export class RefreshDto {
  @IsNotEmpty()
  refreshToken!: string;
}

export class ResetPasswordDto {
  @Matches(PHONE_RE, { message: '手机号格式不正确' })
  phone!: string;

  @Length(6, 6)
  code!: string;

  @Matches(PASSWORD_RE, { message: '密码至少 8 位，需包含字母和数字' })
  password!: string;
}
