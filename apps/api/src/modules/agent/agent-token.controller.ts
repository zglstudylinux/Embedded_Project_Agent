import { Controller, Post, Req, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthedRequest } from '../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * 签发 Agent 短时 token（5 分钟）。
 * 浏览器用它直连 Python Agent 的 SSE 端点，避免长期凭证暴露。
 */
@Controller('agent')
export class AgentTokenController {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('token')
  async issue(@Req() req: AuthedRequest) {
    const user = await this.prisma.withRetry(() =>
      this.prisma.user.findUnique({
        where: { id: req.user.sub },
        select: { id: true, phone: true, role: true, disabled: true },
      }),
    );

    if (!user || user.disabled) {
      throw new UnauthorizedException('用户不存在或已禁用');
    }

    const token = await this.jwt.signAsync(
      { sub: user.id, phone: user.phone, role: user.role },
      {
        secret: process.env.AGENT_JWT_SECRET,
        expiresIn: '5m' as `${number}m`,
      },
    );

    return {
      token,
      expiresIn: 300,
      // Agent 端点的相对路径（浏览器经 Next.js rewrite 访问）
      endpoint: '/agent/chat',
    };
  }
}
