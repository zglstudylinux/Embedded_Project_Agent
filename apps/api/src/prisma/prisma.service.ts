import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const logger = new Logger('PrismaService');

/**
 * Prisma 服务：带连接重试与自动重连。
 *
 * 背景：WSL2 的 localhost 端口转发会间歇性抖动，
 * Prisma 的连接池一旦失效不会自动恢复，导致后续查询全部 P1001。
 * 这里在查询失败时自动重连。
 */
export class PrismaService extends PrismaClient {
  private reconnecting: Promise<void> | null = null;
  private lastReconnectAt = 0;

  async onModuleInit(): Promise<void> {
    await this.connectWithRetry();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * 带重试的连接。WSL 容器启动或端口转发建立需要几秒。
   */
  private async connectWithRetry(maxAttempts = 10): Promise<void> {
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await this.$connect();
        logger.log('数据库连接成功');
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        if (attempt === maxAttempts) {
          logger.error(`数据库连接失败（已重试 ${maxAttempts} 次）：${message}`);
          throw error;
        }

        logger.warn(`数据库未就绪，重试中（${attempt}/${maxAttempts}）`);
        await new Promise((resolve) => setTimeout(resolve, Math.min(attempt * 1000, 5000)));
      }
    }
  }

  /**
   * 判断是否为连接类错误（P1001 无法连接 / P1017 连接关闭）。
   */
  private isConnectionError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false;
    const code = (error as { code?: string }).code;
    return code === 'P1001' || code === 'P1017' || code === 'P1008';
  }

  /** 重连（并发安全，5 秒内只重连一次） */
  private async reconnect(): Promise<void> {
    const now = Date.now();
    if (now - this.lastReconnectAt < 5000 && this.reconnecting) {
      return this.reconnecting;
    }

    if (this.reconnecting) return this.reconnecting;

    this.reconnecting = (async () => {
      try {
        await this.$disconnect();
      } catch {
        // 忽略断开错误
      }

      for (let attempt = 1; attempt <= 5; attempt += 1) {
        try {
          await this.$connect();
          this.lastReconnectAt = Date.now();
          logger.log('数据库重连成功');
          return;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, attempt * 500));
        }
      }
      logger.error('数据库重连失败');
    })();

    try {
      await this.reconnecting;
    } finally {
      this.reconnecting = null;
    }
  }

  /**
   * 包装查询：连接类错误时自动重连并重试一次。
   */
  async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (!this.isConnectionError(error)) throw error;

      logger.warn('检测到数据库连接中断，正在重连…');
      await this.reconnect();

      return operation();
    }
  }
}
