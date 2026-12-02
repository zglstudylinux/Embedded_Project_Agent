import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { Public, type AuthedRequest } from './auth.guard';
import { LoginDto, RefreshDto, RegisterDto, ResetPasswordDto, SendSmsDto } from './auth.dto';

const REFRESH_COOKIE = 'ep_refresh';
const REFRESH_MAX_AGE = 7 * 86400_000;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('sms/send')
  async sendSms(@Body() dto: SendSmsDto) {
    return this.auth.sendSmsCode(dto.phone, dto.purpose ?? 'register');
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const tokens = await this.auth.register(dto);
    this.setRefreshCookie(res, tokens.refreshToken);
    return { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const tokens = await this.auth.login(dto.phone, dto.password);
    this.setRefreshCookie(res, tokens.refreshToken);
    return { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn };
  }

  @Public()
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: AuthedRequest, @Body() dto: Partial<RefreshDto>) {
    const token = dto.refreshToken ?? this.readRefreshCookie(req);
    if (!token) throw new UnauthorizedException('缺少刷新令牌');
    return this.auth.refresh(token);
  }

  @Public()
  @HttpCode(200)
  @Post('logout')
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    const token = this.readRefreshCookie(req);
    if (token) await this.auth.logout(token);
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(200)
  @Post('password/reset')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.phone, dto.code, dto.password);
    return { ok: true };
  }

  @Get('me')
  me(@Req() req: AuthedRequest) {
    return req.user;
  }

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: REFRESH_MAX_AGE,
    });
  }

  private readRefreshCookie(req: AuthedRequest): string | undefined {
    const cookies = (req as unknown as { cookies?: Record<string, string> }).cookies;
    return cookies?.[REFRESH_COOKIE];
  }
}
