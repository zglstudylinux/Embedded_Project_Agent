import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { SmsService } from './sms.service';

const CODE_TTL_MINUTES = 5;
const CODE_RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const REFRESH_TTL_DAYS = 7;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface JwtPayload {
  sub: string;
  phone: string;
  role: 'user' | 'admin';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sms: SmsService,
  ) {}

  // ---------------- 短信验证码 ----------------

  async sendSmsCode(phone: string, purpose = 'register'): Promise<{ cooldown: number }> {
    const recent = await this.prisma.smsCode.findFirst({
      where: {
        phone,
        purpose,
        createdAt: { gt: new Date(Date.now() - CODE_RESEND_SECONDS * 1000) },
        usedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (recent) {
      throw new ConflictException(`请 ${CODE_RESEND_SECONDS} 秒后再试`);
    }

    if (purpose === 'register') {
      const exists = await this.prisma.user.findUnique({ where: { phone } });
      if (exists) throw new ConflictException('该手机号已注册');
    }

    const code = this.sms.generateCode();
    await this.prisma.smsCode.create({
      data: {
        phone,
        code,
        purpose,
        expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
      },
    });

    await this.sms.send(phone, code, purpose);
    return { cooldown: CODE_RESEND_SECONDS };
  }

  /** 校验验证码：一次性使用、限制尝试次数 */
  private async consumeSmsCode(phone: string, code: string, purpose: string): Promise<void> {
    const record = await this.prisma.smsCode.findFirst({
      where: { phone, purpose, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) throw new UnauthorizedException('验证码已过期，请重新获取');
    if (record.attempts >= MAX_ATTEMPTS) {
      throw new UnauthorizedException('尝试次数过多，请重新获取验证码');
    }
    if (record.code !== code) {
      await this.prisma.smsCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('验证码错误');
    }

    await this.prisma.smsCode.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
  }

  // ---------------- 注册与登录 ----------------

  async register(params: {
    phone: string;
    code: string;
    password: string;
    nickname?: string;
  }): Promise<AuthTokens> {
    await this.consumeSmsCode(params.phone, params.code, 'register');

    const exists = await this.prisma.user.findUnique({ where: { phone: params.phone } });
    if (exists) throw new ConflictException('该手机号已注册');

    const passwordHash = await argon2.hash(params.password, { type: argon2.argon2id });

    const user = await this.prisma.withRetry(() =>
      this.prisma.user.create({
        data: {
          phone: params.phone,
          passwordHash,
          nickname: params.nickname ?? `用户${params.phone.slice(-4)}`,
        },
      }),
    );

    return this.issueTokens({ sub: user.id, phone: user.phone, role: user.role });
  }

  async login(phone: string, password: string): Promise<AuthTokens> {
    const user = await this.prisma.withRetry(() =>
      this.prisma.user.findUnique({ where: { phone } }),
    );

    // 恒定时间：用户不存在时也做一次 hash 校验，避免枚举
    if (!user) {
      await argon2.hash('dummy', { type: argon2.argon2id });
      throw new UnauthorizedException('手机号或密码错误');
    }
    if (user.disabled) throw new UnauthorizedException('账号已被禁用');

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new UnauthorizedException('手机号或密码错误');

    await this.prisma
      .withRetry(() =>
        this.prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        }),
      )
      .catch(() => undefined); // 登录时间戳失败不应阻塞登录

    return this.issueTokens({ sub: user.id, phone: user.phone, role: user.role });
  }

  // ---------------- Token 管理 ----------------

  private async issueTokens(payload: JwtPayload): Promise<AuthTokens> {
    // @nestjs/jwt 的 expiresIn 使用 ms 库的模板字面量类型，运行时接受普通字符串
    const expiresIn = (process.env.JWT_ACCESS_TTL ?? '15m') as `${number}m`;
    const accessToken = await this.jwt.signAsync(
      { sub: payload.sub, phone: payload.phone, role: payload.role },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn,
      },
    );

    // Refresh Token：随机串，只存哈希
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshTokenHash = this.hashToken(refreshToken);

    await this.prisma.withRetry(() =>
      this.prisma.userSession.create({
        data: {
          userId: payload.sub,
          refreshTokenHash,
          expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 86400_000),
        },
      }),
    );

    return { accessToken, refreshToken, expiresIn: 900 };
  }

  /** 刷新：轮转 refresh token + 重用检测 */
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const hash = this.hashToken(refreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });

    if (!session) throw new UnauthorizedException('登录已失效，请重新登录');

    if (session.revokedAt) {
      // 重放攻击：撤销该用户全部会话
      await this.prisma.userSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('检测到异常登录，请重新登录');
    }

    if (session.expiresAt < new Date()) {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens({
      sub: session.user.id,
      phone: session.user.phone,
      role: session.user.role,
    });
  }

  async logout(refreshToken: string): Promise<void> {
    const hash = this.hashToken(refreshToken);
    await this.prisma.userSession.updateMany({
      where: { refreshTokenHash: hash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** 重置密码：校验验证码后更新 hash，并撤销所有会话 */
  async resetPassword(phone: string, code: string, newPassword: string): Promise<void> {
    await this.consumeSmsCode(phone, code, 'reset');

    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) throw new UnauthorizedException('用户不存在');

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      this.prisma.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
