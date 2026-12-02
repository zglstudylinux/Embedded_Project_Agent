import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmbeddingService } from './embedding.service';

const KB_SEEDS = [
  {
    slug: 'kb-official-hardware',
    name: '开发板硬件资料',
    description: '原理图、芯片数据手册、参考手册',
  },
  {
    slug: 'kb-official-projects',
    name: '项目源码与文档',
    description: '项目源码、BOM、调试记录、项目文档',
  },
  {
    slug: 'kb-user-uploads',
    name: '用户上传',
    description: '后续开放的用户自建知识库',
  },
] as const;

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embedding: EmbeddingService,
  ) {}

  async listBases() {
    const bases = await this.prisma.withRetry(() =>
      this.prisma.knowledgeBase.findMany({ orderBy: { slug: 'asc' } }),
    );

    // 附带每个库的文档数与块数
    const stats = await this.prisma.withRetry(() =>
      this.prisma.document.groupBy({
        by: ['knowledgeBaseId', 'status'],
        _count: { _all: true },
        _sum: { chunkCount: true },
      }),
    );

    return bases.map((base) => {
      const own = stats.filter((s) => s.knowledgeBaseId === base.id);
      return {
        ...base,
        documentCount: own.reduce((sum, s) => sum + s._count._all, 0),
        chunkCount: own.reduce((sum, s) => sum + (s._sum.chunkCount ?? 0), 0),
        readyCount: own.find((s) => s.status === 'ready')?._count._all ?? 0,
        failedCount: own.find((s) => s.status === 'failed')?._count._all ?? 0,
      };
    });
  }

  /** 首次启动时写入分区（幂等） */
  async ensureSeeded(): Promise<void> {
    for (const seed of KB_SEEDS) {
      await this.prisma.knowledgeBase.upsert({
        where: { slug: seed.slug },
        create: {
          slug: seed.slug,
          name: seed.name,
          description: seed.description,
          ragflowDatasetId: seed.slug,
          official: true,
        },
        update: { name: seed.name, description: seed.description },
      });
    }
  }

  async listDocuments(params: { kbSlug?: string; status?: string }) {
    return this.prisma.withRetry(() =>
      this.prisma.document.findMany({
        where: {
          ...(params.kbSlug ? { knowledgeBase: { slug: params.kbSlug } } : {}),
          ...(params.status ? { status: params.status as never } : {}),
        },
        include: { knowledgeBase: { select: { slug: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }

  /** 健康检查：数据库 + embedding 提供方 */
  async health() {
    const checks: Record<string, { ok: boolean; detail: string }> = {};

    try {
      const chunkCount = await this.prisma.documentChunk.count();
      const docCount = await this.prisma.document.count();
      checks.database = {
        ok: true,
        detail: `${docCount} 个文档 / ${chunkCount} 个切块`,
      };
    } catch (error) {
      checks.database = {
        ok: false,
        detail: error instanceof Error ? error.message : 'unknown',
      };
    }

    const provider = this.embedding.providerName;
    checks.embedding = {
      ok: true,
      detail: provider.startsWith('api:')
        ? `${provider}（外部 API）`
        : `${provider}（本地，关键词级效果）`,
    };

    const allOk = Object.values(checks).every((c) => c.ok);

    return {
      ok: allOk,
      message: allOk
        ? `本地检索就绪 · ${checks.database?.detail}`
        : '部分组件异常',
      checks,
    };
  }
}
