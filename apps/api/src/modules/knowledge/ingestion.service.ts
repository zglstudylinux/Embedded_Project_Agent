import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { chunksToMarkdown, extractSourceChunks } from './code-chunker';
import { EmbeddingService } from './embedding.service';

/**
 * 文档切块：按标题层级切 Markdown / 按段落切纯文本。
 * 源码走 code-chunker，不走这里。
 */
interface TextChunk {
  content: string;
  page: number | null;
}

const MAX_CHUNK_CHARS = 1600; // 约 800-1000 token
const MIN_CHUNK_CHARS = 120;

/** 按 Markdown 标题切块（保留标题上下文） */
function chunkMarkdown(markdown: string): TextChunk[] {
  const lines = markdown.split('\n');
  const chunks: TextChunk[] = [];
  let buffer: string[] = [];
  let currentHeading = '';
  let bufferLength = 0;

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text.length >= MIN_CHUNK_CHARS || (text.length > 0 && chunks.length === 0)) {
      chunks.push({
        content: currentHeading ? `${currentHeading}\n\n${text}` : text,
        page: null,
      });
    }
    buffer = [];
    bufferLength = 0;
  };

  for (const line of lines) {
    // 遇到二级及以上标题，作为新块的边界
    if (/^#{1,3}\s+/.test(line) && bufferLength > MIN_CHUNK_CHARS) {
      flush();
      currentHeading = line;
      continue;
    }

    if (/^#{1,3}\s+/.test(line)) {
      currentHeading = line;
    }

    buffer.push(line);
    bufferLength += line.length + 1;

    if (bufferLength >= MAX_CHUNK_CHARS) flush();
  }

  flush();
  return chunks;
}

/** 纯文本按段落切块 */
function chunkPlainText(text: string): TextChunk[] {
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
  const chunks: TextChunk[] = [];
  let buffer = '';
  let pageNumber = 1;

  for (const paragraph of paragraphs) {
    // PDF 提取的文本常带 [PAGE N] 或分页符标记
    const pageMatch = /\[?(?:PAGE|Page|第)\s*(\d+)\s*(?:页|PAGE)?\]?/.exec(paragraph);
    if (pageMatch?.[1]) pageNumber = Number(pageMatch[1]);

    if (buffer.length + paragraph.length > MAX_CHUNK_CHARS && buffer.length > MIN_CHUNK_CHARS) {
      chunks.push({ content: buffer.trim(), page: pageNumber });
      buffer = '';
    }

    buffer += `${paragraph}\n\n`;
  }

  if (buffer.trim().length > 0) {
    chunks.push({ content: buffer.trim(), page: pageNumber });
  }

  return chunks;
}

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embedding: EmbeddingService,
  ) {}

  /**
   * 入库主流程：解析 → 切块 → 向量化 → 写库 → 建索引。
   *
   * 全部在本地完成，不依赖外部 RAG 服务。
   */
  async ingest(params: {
    file: Express.Multer.File;
    kbSlug: string;
    kind: string;
    tags: string[];
    uploadedById: string;
  }) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { slug: params.kbSlug } });
    if (!kb) throw new NotFoundException(`知识库 ${params.kbSlug} 不存在`);

    const fileName = params.file.originalname;
    const isZip = fileName.toLowerCase().endsWith('.zip');
    const isMarkdown = /\.(md|markdown|txt)$/i.test(fileName);

    if (!isZip && !isMarkdown) {
      throw new BadRequestException(
        '当前仅支持 Markdown/纯文本（.md/.txt）与源码包（.zip）。PDF 需配置外部解析服务。',
      );
    }

    const doc = await this.prisma.document.create({
      data: {
        knowledgeBaseId: kb.id,
        title: isZip ? `${fileName.replace(/\.zip$/i, '')}（源码索引）` : fileName,
        kind: params.kind as never,
        status: 'parsing',
        fileName,
        mimeType: params.file.mimetype || 'text/plain',
        sizeBytes: params.file.size,
        storageKey: `${params.kbSlug}/${Date.now()}-${fileName}`,
        tags: params.tags,
        uploadedById: params.uploadedById,
      },
    });

    try {
      const chunks = isZip
        ? await this.ingestZip(params.file.buffer)
        : this.ingestText(params.file.buffer.toString('utf8'), isMarkdown);

      if (chunks.length === 0) {
        throw new BadRequestException('未解析出任何内容，请检查文件');
      }

      await this.writeChunks(doc.id, chunks);

      await this.prisma.document.update({
        where: { id: doc.id },
        data: { status: 'ready', chunkCount: chunks.length },
      });

      this.logger.log(`入库完成：${fileName} → ${chunks.length} 块`);

      return {
        id: doc.id,
        status: 'ready',
        chunks: chunks.length,
        embedding: this.embedding.providerName,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`入库失败：${message}`);

      await this.prisma.document.update({
        where: { id: doc.id },
        data: { status: 'failed', errorMessage: message.slice(0, 500) },
      });

      throw error instanceof BadRequestException
        ? error
        : new BadRequestException(message);
    }
  }

  private ingestText(text: string, isMarkdown: boolean): TextChunk[] {
    return isMarkdown ? chunkMarkdown(text) : chunkPlainText(text);
  }

  private async ingestZip(buffer: Buffer): Promise<TextChunk[]> {
    const { chunks } = await extractSourceChunks(buffer);

    return chunks.map((chunk) => ({
      content: chunk.content,
      page: null,
      // 源码块自带路径与行号，写入独立字段便于结构化过滤
      ...({ filePath: chunk.path, startLine: chunk.startLine, endLine: chunk.endLine } as object),
    })) as TextChunk[];
  }

  /** 批量向量化并写入（分批 32 条，避免内存与超时） */
  private async writeChunks(
    documentId: string,
    chunks: Array<
      TextChunk & { filePath?: string; startLine?: number; endLine?: number }
    >,
  ): Promise<void> {
    const batchSize = 32;

    for (let start = 0; start < chunks.length; start += batchSize) {
      const batch = chunks.slice(start, start + batchSize);
      const vectors = await this.embedding.embed(batch.map((chunk) => chunk.content));

      for (const [index, chunk] of batch.entries()) {
        const vector = vectors[index];
        const chunkIndex = start + index;
        const vectorLiteral = vector ? `[${vector.join(',')}]` : null;

        await this.prisma.$executeRawUnsafe(
          `
          INSERT INTO document_chunks
            (id, document_id, chunk_index, content, page, file_path, start_line, end_line, embedding, created_at)
          VALUES
            (gen_random_uuid(), $1::uuid, $2, $3, $4, $5, $6, $7, $8::vector, NOW())
          `,
          documentId,
          chunkIndex,
          chunk.content,
          chunk.page,
          chunk.filePath ?? null,
          chunk.startLine ?? null,
          chunk.endLine ?? null,
          vectorLiteral,
        );
      }

      this.logger.debug(`已写入 ${Math.min(start + batchSize, chunks.length)}/${chunks.length} 块`);
    }
  }

  /** 删除文档及其切块 */
  async deleteDocument(id: string) {
    const doc = await this.prisma.document.findUnique({ where: { id } });
    if (!doc) throw new NotFoundException('文档不存在');

    await this.prisma.document.delete({ where: { id } });
    return { ok: true };
  }
}
