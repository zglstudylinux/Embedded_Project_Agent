import { Controller, Get, Patch, Body, Req } from '@nestjs/common';
import { IsOptional, IsString, Length } from 'class-validator';
import type { AuthedRequest } from '../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @Length(1, 30)
  nickname?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  avatarUrl?: string;
}

@Controller('users')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  async me(@Req() req: AuthedRequest) {
    const user = await this.prisma.withRetry(() =>
      this.prisma.user.findUnique({
        where: { id: req.user.sub },
        select: {
        id: true,
        phone: true,
        nickname: true,
        email: true,
        avatarUrl: true,
        role: true,
        plan: true,
          createdAt: true,
        },
      }),
    );

    if (!user) return null;

    // 手机号脱敏展示
    return {
      ...user,
      phone: `${user.phone.slice(0, 3)}****${user.phone.slice(-4)}`,
    };
  }

  @Patch('me')
  async update(@Req() req: AuthedRequest, @Body() dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: req.user.sub },
      data: {
        ...(dto.nickname !== undefined ? { nickname: dto.nickname } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
      },
      select: { id: true, nickname: true, avatarUrl: true },
    });
    return user;
  }
}
