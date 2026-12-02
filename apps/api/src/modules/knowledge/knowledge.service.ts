import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RagflowClient } from './ragflow.client';
import { chunksToMarkdown, extractSourceChunks } from './code-chunker';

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

const KIND_TO_KB: Record<string, string> = {
  datasheet: 'kb-official-hardware',
  schematic: 'kb-official-hardware',
  manual: 'kb-official-hardware',
  source_code: 'kb-official-projects',
  project_doc: 'kb-official-projects',
};

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ragflow: RagflowClient,
  ) {}

  async listBases() {
    return this.prisma.knowledgeBase.findMany({ orderBy: { slug: 'asc' } });
  }

  /** 首次启动时把分区写入数据库（幂等） */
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
    return this.prisma.document.findMany({
      where: {
        ...(params.kbSlug ? { knowledgeBase: { slug: params.kbSlug } } : {}),
        ...(params.status ? { status: params.status as never } : {}),
      },
      include: { knowledgeBase: { select: { slug: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async upload(params: {
    file?: Express.Multer.File;
    kbSlug?: string;
    kind?: string;
    tags?: string[];
    uploadedById: string;
  }) {
    if (!params.file) throw new BadRequestException('未收到文件');

    const kbSlug = params.kbSlug ?? KIND_TO_KB[params.kind ?? 'other'] ?? 'kb-official-projects';
    const base = await this.prisma.knowledgeBase.findUnique({ where: { slug: kbSlug } });
    if (!base) throw new NotFoundException(`知识库 ${kbSlug} 不存在`);

    // 源码 zip 走专用切块流水线
    if (params.file.originalname.toLowerCase().endsWith('.zip')) {
      return this.uploadSourceZip({
        file: params.file,
        base,
        kbSlug,
        kind: params.kind ?? 'source_code',
        tags: params.tags ?? [],
        uploadedById: params.uploadedById,
      });
    }

    const doc = await this.prisma.document.create({
      data: {
        knowledgeBaseId: base.id,
        title: params.file.originalname,
        kind: (params.kind as never) ?? 'other',
        status: 'uploading',
        fileName: params.file.originalname,
        mimeType: params.file.mimetype,
        sizeBytes: params.file.size,
        storageKey: `${kbSlug}/${Date.now()}-${params.file.originalname}`,
        tags: params.tags ?? [],
        uploadedById: params.uploadedById,
      },
    });

    try {
      const uploaded = await this.ragflow.uploadDocument({
        datasetId: base.ragflowDatasetId,
        fileName: params.file.originalname,
        buffer: params.file.buffer,
        mimeType: params.file.mimetype,
      });

      await this.ragflow.startParsing(base.ragflowDatasetId, [uploaded.id]);

      await this.prisma.document.update({
        where: { id: doc.id },
        data: { ragflowDocId: uploaded.id, status: 'parsing' },
      });

      return { id: doc.id, status: 'parsing' };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`文档入库失败：${message}`);
      await this.prisma.document.update({
        where: { id: doc.id },
        data: { status: 'failed', errorMessage: message.slice(0, 500) },
      });
      throw new BadRequestException(message);
    }
  }

  /**
   * 源码包入库：切块 → 合并为 Markdown → 上传 RAGFlow。
   *
   * 源码不能直接丢给 RAGFlow 的通用切块器，否则会切出语义碎片。
   * 这里先按文件与函数边界切好，块头注入路径与行号。
   */
  private async uploadSourceZip(params: {
    file: Express.Multer.File;
    base: { id: string; ragflowDatasetId: string };
    kbSlug: string;
    kind: string;
    tags: string[];
    uploadedById: string;
  }) {
    const projectName = params.file.originalname.replace(/\.zip$/i, '');

    const { chunks, files, skipped } = await extractSourceChunks(params.file.buffer);

    this.logger.log(
      `源码切块完成：${files.length} 个文件 → ${chunks.length} 个代码块` +
        (skipped.length > 0 ? `（跳过 ${skipped.length} 项）` : ''),
    );

    const markdown = chunksToMarkdown(chunks, projectName);
    const documentName = `${projectName}.md`;

    const doc = await this.prisma.document.create({
      data: {
        knowledgeBaseId: params.base.id,
        title: `${projectName}（源码索引）`,
        kind: params.kind as never,
        status: 'uploading',
        fileName: documentName,
        mimeType: 'text/markdown',
        sizeBytes: Buffer.byteLength(markdown, 'utf8'),
        storageKey: `${params.kbSlug}/${Date.now()}-${documentName}`,
        tags: params.tags,
        uploadedById: params.uploadedById,
      },
    });

    try {
      const uploaded = await this.ragflow.uploadDocument({
        datasetId: params.base.ragflowDatasetId,
        fileName: documentName,
        buffer: Buffer.from(markdown, 'utf8'),
        mimeType: 'text/markdown',
      });

      await this.ragflow.startParsing(params.base.ragflowDatasetId, [uploaded.id]);

      await this.prisma.document.update({
        where: { id: doc.id },
        data: {
          ragflowDocId: uploaded.id,
          status: 'parsing',
          chunkCount: chunks.length,
        },
      });

      return {
        id: doc.id,
        status: 'parsing',
        indexed: {
          files: files.length,
          chunks: chunks.length,
          skipped: skipped.length,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`源码包入库失败：${message}`);
      await this.prisma.document.update({
        where: { id: doc.id },
        data: { status: 'failed', errorMessage: message.slice(0, 500) },
      });
      throw new BadRequestException(message);
    }
  }

  /** 轮询解析状态，供前端展示进度 */
  async syncStatus(documentId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { knowledgeBase: true },
    });
    if (!doc) throw new NotFoundException('文档不存在');
    if (!doc.ragflowDocId) return doc;

    const remote = await this.ragflow.getDocumentStatus(
      doc.knowledgeBase.ragflowDatasetId,
      doc.ragflowDocId,
    );

    const status =
      remote.status === 'DONE' ? 'ready' : remote.status === 'FAIL' ? 'failed' : 'parsing';

    return this.prisma.document.update({
      where: { id: doc.id },
      data: {
        status,
        chunkCount: remote.chunkCount,
        errorMessage: status === 'failed' ? remote.error?.slice(0, 500) : null,
      },
    });
  }

  async reindex(documentId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { knowledgeBase: true },
    });
    if (!doc?.ragflowDocId) throw new NotFoundException('文档不存在或未入库');

    await this.ragflow.startParsing(doc.knowledgeBase.ragflowDatasetId, [doc.ragflowDocId]);
    await this.prisma.document.update({
      where: { id: doc.id },
      data: { status: 'parsing', errorMessage: null },
    });
    return { ok: true };
  }

  async remove(documentId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { knowledgeBase: true },
    });
    if (!doc) throw new NotFoundException('文档不存在');

    if (doc.ragflowDocId) {
      await this.ragflow
        .deleteDocument(doc.knowledgeBase.ragflowDatasetId, [doc.ragflowDocId])
        .catch((error) => this.logger.warn(`RAGFlow 删除失败：${error}`));
    }

    await this.prisma.document.delete({ where: { id: documentId } });
    return { ok: true };
  }

  async health() {
    return this.ragflow.health();
  }
}
