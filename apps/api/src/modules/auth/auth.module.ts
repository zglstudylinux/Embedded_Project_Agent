import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard, RolesGuard } from './auth.guard';
import { ConsoleSmsSender, SMS_SENDER, SmsService, TencentSmsSender } from './sms.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    SmsService,
    {
      provide: SMS_SENDER,
      useFactory: () =>
        process.env.SMS_PROVIDER === 'tencent' ? new TencentSmsSender() : new ConsoleSmsSender(),
    },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
