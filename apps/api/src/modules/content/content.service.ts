import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { ContentType, PublishStatus } from '@prisma/client';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaService } from '../../prisma/prisma.service';
import { parseMarkdown } from './markdown.service';
import { CoverService } from './cover.service';

export interface UploadResult {
  slug: string;
  title: string;
  status: 'created' | 'updated';
  coverUrl: string | null;
}

/** 封面静态目录：由 NestJS 以静态资源方式暴露 */
const COVER_ROOT = process.env.COVER_ROOT ?? join(process.cwd(), '.data', 'covers');

@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly coverService: CoverService,
  ) {}

  /** 列表：前台只返回 published；支持关键词与分类过滤 */
  async list(params: {
    type: ContentType;
    q?: string;
    category?: string;
    page?: number;
    pageSize?: number;
    includeDrafts?: boolean;
  }) {
    return this.prisma.withRetry(() => this.listInner(params));
  }

  private async listInner(params: {
    type: ContentType;
    q?: string;
    category?: string;
    page?: number;
    pageSize?: number;
    includeDrafts?: boolean;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));

    const where = {
      type: params.type,
      ...(params.includeDrafts ? {} : { status: 'published' as PublishStatus }),
      ...(params.category ? { category: params.category } : {}),
      ...(params.q
        ? {
            OR: [
              { title: { contains: params.q, mode: 'insensitive' as const } },
              { summary: { contains: params.q, mode: 'insensitive' as const } },
              { body: { contains: params.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.contentEntry.findMany({
        where,
        select: {
          slug: true,
          title: true,
          summary: true,
          category: true,
          tags: true,
          coverUrl: true,
          sortOrder: true,
          publishedAt: true,
          viewCount: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { publishedAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.contentEntry.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async detail(type: ContentType, slug: string) {
    return this.prisma.withRetry(() => this.detailInner(type, slug));
  }

  private async detailInner(type: ContentType, slug: string) {
    const entry = await this.prisma.contentEntry.findUnique({
      where: { type_slug: { type, slug } },
    });
    if (!entry) throw new NotFoundException('内容不存在');

    // 浏览量自增（异步，不阻塞响应）
    void this.prisma.contentEntry
      .update({ where: { id: entry.id }, data: { viewCount: { increment: 1 } } })
      .catch(() => undefined);

    return entry;
  }

  async categories(type: ContentType) {
    const rows = await this.prisma.contentEntry.groupBy({
      by: ['category'],
      where: { type, status: 'published', category: { not: null } },
      _count: { _all: true },
    });

    return rows
      .filter((row) => row.category)
      .map((row) => ({ category: row.category!, count: row._count._all }));
  }

  /**
   * 上传 MD：按 (type, slug) 幂等 upsert。
   * 重复上传同一 slug 视为更新，URL 不变。
   */
  async upload(raw: string, fileName: string): Promise<UploadResult> {
    return this.prisma.withRetry(() => this.uploadInner(raw, fileName));
  }

  private async uploadInner(raw: string, fileName: string): Promise<UploadResult> {
    const parsed = parseMarkdown(raw, fileName);
    const fm = parsed.frontmatter;

    const existing = await this.prisma.contentEntry.findUnique({
      where: { type_slug: { type: fm.type, slug: fm.slug } },
    });

    // 封面：frontmatter 显式指定 URL 时直接用；否则自动生成
    const coverUrl = await this.resolveCover(fm);

    const data = {
      title: fm.title,
      summary: fm.summary ?? null,
      category: fm.category ?? null,
      tags: fm.tags,
      body: parsed.body,
      headings: parsed.headings,
      coverUrl,
      sourceUrl: fm.source_url ?? null,
      sortOrder: fm.order,
      status: fm.status,
      publishedAt: fm.status === 'published' ? (existing?.publishedAt ?? new Date()) : null,
    };

    if (existing) {
      await this.prisma.contentEntry.update({ where: { id: existing.id }, data });
      return { slug: fm.slug, title: fm.title, status: 'updated', coverUrl };
    }

    await this.prisma.contentEntry.create({
      data: { type: fm.type, slug: fm.slug, ...data },
    });
    return { slug: fm.slug, title: fm.title, status: 'created', coverUrl };
  }

  /**
   * 决定封面：
   * - cover 是具体 URL → 直接使用
   * - cover=auto → 生成 PNG 落到 .data/covers/<type>/<slug>.png
   * - 生成失败 → 返回 null（前台用渐变占位，不阻塞上传）
   */
  private async resolveCover(fm: {
    cover: string;
    slug: string;
    type: ContentType;
    title: string;
    category?: string;
    tags: string[];
  }): Promise<string | null> {
    if (fm.cover !== 'auto') return fm.cover;

    const buffer = await this.coverService.generate({
      type: fm.type,
      title: fm.title,
      category: fm.category,
      tags: fm.tags,
    });
    if (!buffer) return null;

    try {
      const dir = join(COVER_ROOT, fm.type);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

      const filePath = join(dir, `${fm.slug}.png`);
      writeFileSync(filePath, buffer);
      return `/covers/${fm.type}/${fm.slug}.png`;
    } catch (error) {
      this.logger.warn(
        `封面写入失败：${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /** 批量上传（zip 解压后逐个调用） */
  async uploadMany(files: Array<{ content: string; name: string }>) {
    const results: Array<{ file: string; ok: boolean; message: string }> = [];

    for (const file of files) {
      try {
        const result = await this.upload(file.content, file.name);
        results.push({
          file: file.name,
          ok: true,
          message: `${result.status === 'created' ? '已创建' : '已更新'}：${result.title}`,
        });
      } catch (error) {
        results.push({
          file: file.name,
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return {
      total: files.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }

  async updateStatus(type: ContentType, slug: string, status: PublishStatus) {
    const entry = await this.prisma.contentEntry.findUnique({
      where: { type_slug: { type, slug } },
    });
    if (!entry) throw new NotFoundException('内容不存在');

    await this.prisma.contentEntry.update({
      where: { id: entry.id },
      data: { status, publishedAt: status === 'published' ? new Date() : entry.publishedAt },
    });
    return { ok: true };
  }

  async setCover(type: ContentType, slug: string, coverUrl: string) {
    await this.prisma.contentEntry.update({
      where: { type_slug: { type, slug } },
      data: { coverUrl },
    });
    return { ok: true };
  }

  async remove(type: ContentType, slug: string) {
    await this.prisma.contentEntry.delete({ where: { type_slug: { type, slug } } });
    return { ok: true };
  }
}
