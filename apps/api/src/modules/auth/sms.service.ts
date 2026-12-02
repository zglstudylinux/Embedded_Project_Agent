import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';

export interface SmsSender {
  send(phone: string, code: string, purpose: string): Promise<void>;
}

export const SMS_SENDER = 'SMS_SENDER';

/** 本地开发：验证码打到控制台，固定 123456 便于联调 */
@Injectable()
export class ConsoleSmsSender implements SmsSender {
  private readonly logger = new Logger(ConsoleSmsSender.name);

  async send(phone: string, code: string, purpose: string): Promise<void> {
    this.logger.warn(`[MOCK 短信] ${phone} purpose=${purpose} code=${code}`);
  }
}

/** 腾讯云短信：M5 上线前实现 */
@Injectable()
export class TencentSmsSender implements SmsSender {
  private readonly logger = new Logger(TencentSmsSender.name);

  async send(phone: string, code: string, purpose: string): Promise<void> {
    // 上线时接入 tencentcloud-sdk-nodejs-sms
    void phone;
    void code;
    void purpose;
    throw new Error('腾讯云短信未配置，请设置 SMS_PROVIDER=console 或实现 TencentSmsSender');
  }
}

@Injectable()
export class SmsService {
  constructor(@Inject(SMS_SENDER) private readonly sender: SmsSender) {}

  /** 生成 6 位数字验证码（加密安全随机） */
  generateCode(): string {
    return String(randomInt(100000, 1000000));
  }

  async send(phone: string, code: string, purpose: string): Promise<void> {
    await this.sender.send(phone, code, purpose);
  }
}
