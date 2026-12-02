import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';

import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CredentialsModule } from './modules/credentials/credentials.module';
import { ContentModule } from './modules/content/content.module';
import { ShowcaseModule } from './modules/showcase/showcase.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { InternalModule } from './modules/internal/internal.module';
import { AgentTokenModule } from './modules/agent/agent-token.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env', '../../.env.local', '../../.env'],
    }),
    // 全局限流：默认 60 次/分钟，敏感接口单独收紧
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),

    PrismaModule,
    AuthModule,
    UsersModule,
    CredentialsModule,
    ContentModule,
    ShowcaseModule,
    KnowledgeModule,
    InternalModule,
    AgentTokenModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
