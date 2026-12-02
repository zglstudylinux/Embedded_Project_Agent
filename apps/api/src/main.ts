import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { loadEnv } from './config/env';

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? 'http://127.0.0.1:3000,http://localhost:3000').split(','),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // 生成的封面以静态资源暴露
  const coverRoot = process.env.COVER_ROOT ?? join(process.cwd(), '.data', 'covers');
  app.useStaticAssets(coverRoot, { prefix: '/covers/' });

  app.enableShutdownHooks();

  await app.listen(env.port);
  Logger.log(`API 已启动：http://127.0.0.1:${env.port}/api`, 'Bootstrap');
}

void bootstrap();
