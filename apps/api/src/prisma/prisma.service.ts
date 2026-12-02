import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const logger = new Logger('PrismaService');

/**
 * Prisma 服务：连接重试 + 查询级自动重试。
 *
 * 背景：WSL2 在 Windows 空闲时会回收虚拟机，Docker 服务随之重启，
 * 数据库出现 1-3 秒的连接中断。这在开发环境是常态，
 * 应用层必须能自愈，否则每次都要手动重启服务。
 */
export class PrismaService extends PrismaClient {
  private reconnecting: Promise<void> | null = null;

  async onModuleInit(): Promise<void> {
    await this.connectWithRetry();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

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
        await new Promise((resolve) => setTimeout(resolve, Math.min(attempt * 800, 4000)));
      }
    }
  }

  /** 重连（并发安全：同一时刻只跑一个重连流程） */
  async reconnect(): Promise<void> {
    if (this.reconnecting) return this.reconnecting;

    this.reconnecting = (async () => {
      try {
        await this.$disconnect();
      } catch {
        // 忽略断开错误
      }

      for (let attempt = 1; attempt <= 6; attempt += 1) {
        try {
          await this.$connect();
          logger.log('数据库重连成功');
          return;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, attempt * 400));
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
   * 重试包装：连接类错误时重连并重试一次。
   *
   * 供所有业务查询使用（含原生 $queryRaw）。虽然每个调用点要显式包一层，
   * 但比中间件更可控，且能精确控制哪些操作允许重试。
   */
  async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (!isConnectionError(error)) throw error;

      logger.warn('数据库连接中断，重连后重试');
      await this.reconnect();

      return operation();
    }
  }
}

function isConnectionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code = (error as { code?: string }).code;
  return code === 'P1001' || code === 'P1017' || code === 'P1008';
}
