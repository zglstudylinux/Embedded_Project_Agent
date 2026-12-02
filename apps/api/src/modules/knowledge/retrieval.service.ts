import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmbeddingService } from './embedding.service';

export interface SearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  content: string;
  page: number | null;
  filePath: string | null;
  startLine: number | null;
  /** 向量相似度 0-1 */
  vectorScore: number;
  /** 关键词相似度 0-1 */
  keywordScore: number;
  /** RRF 融合分 0-1 */
  score: number;
}

interface RawRow {
  id: string;
  document_id: string;
  document_title: string;
  content: string;
  page: number | null;
  file_path: string | null;
  start_line: number | null;
  vector_score: number | null;
  keyword_score: number | null;
}

const RRF_K = 60;

@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embedding: EmbeddingService,
  ) {}

  /**
   * 混合检索：向量 + 全文，RRF 融合。
   *
   * 向量擅长语义近似（"怎么配 SPI" 命中 "SPI 初始化"），
   * 全文擅长精确匹配（型号、寄存器名、函数名）。
   * 嵌入式场景两者都重要，缺一不可。
   */
  async search(params: {
    query: string;
    knowledgeBaseIds?: string[];
    topK?: number;
    minScore?: number;
  }): Promise<SearchHit[]> {
    const topK = Math.min(params.topK ?? 6, 20);
    const candidatePool = topK * 4;

    const queryVector = await this.embedding.embedOne(params.query);
    // pgvector 接受 '[1,2,3]' 字符串
    const vectorLiteral = `[${queryVector.join(',')}]`;
    const kbFilter = params.knowledgeBaseIds?.length
      ? `AND d.knowledge_base_id = ANY(ARRAY[${params.knowledgeBaseIds.map((id) => `'${id}'`).join(',')}]::uuid[])`
      : '';

    // 一次查询同时算两种分数，避免两次往返
    const rows = await this.prisma.withRetry(() =>
      this.prisma.$queryRawUnsafe<RawRow[]>(`
        WITH candidates AS (
          SELECT
            c.id,
            c.document_id,
            d.title AS document_title,
            c.content,
            c.page,
            c.file_path,
            c.start_line,
            c.embedding,
            c.tsv,
            d.status
          FROM document_chunks c
          JOIN documents d ON d.id = c.document_id
          WHERE d.status = 'ready' ${kbFilter}
        ),
        scored AS (
          SELECT
            id,
            document_id,
            document_title,
            content,
            page,
            file_path,
            start_line,
            CASE
              WHEN embedding IS NULL THEN 0
              ELSE GREATEST(0, 1 - (embedding <=> $1::vector))
            END AS vector_score,
            CASE
              WHEN tsv IS NULL THEN 0
              ELSE LEAST(1, ts_rank(tsv, plainto_tsquery('simple', $2)) * 4
                + similarity(content, $2))
            END AS keyword_score
          FROM candidates
        )
        SELECT * FROM scored
        ORDER BY GREATEST(vector_score, keyword_score) DESC
        LIMIT $3
      `, vectorLiteral, params.query, candidatePool),
    );

    if (rows.length === 0) return [];

    // RRF 融合：分别按两种分数排名
    const byVector = [...rows].sort((a, b) => (b.vector_score ?? 0) - (a.vector_score ?? 0));
    const byKeyword = [...rows].sort((a, b) => (b.keyword_score ?? 0) - (a.keyword_score ?? 0));

    const fused = new Map<string, { row: RawRow; score: number }>();

    for (const [rank, row] of byVector.entries()) {
      fused.set(row.id, { row, score: 1 / (RRF_K + rank + 1) });
    }
    for (const [rank, row] of byKeyword.entries()) {
      const existing = fused.get(row.id);
      const contribution = 1 / (RRF_K + rank + 1);
      if (existing) existing.score += contribution;
      else fused.set(row.id, { row, score: contribution });
    }

    const minScore = params.minScore ?? 0;

    return [...fused.values()]
      .map(({ row, score }) => ({
        chunkId: row.id,
        documentId: row.document_id,
        documentTitle: row.document_title,
        content: row.content,
        page: row.page,
        filePath: row.file_path,
        startLine: row.start_line,
        vectorScore: Math.round((row.vector_score ?? 0) * 1000) / 1000,
        keywordScore: Math.round((row.keyword_score ?? 0) * 1000) / 1000,
        // RRF 原始分极小（约 0.016-0.033），放大到可读区间
        score: Math.min(1, Math.round(score * 20 * 1000) / 1000),
      }))
      .filter((hit) => hit.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  /** 转成前端/Agent 的引用格式 */
  static toCitation(hit: SearchHit): {
    doc: string;
    page: number | null;
    snippet: string;
    score: number;
    file?: string;
    line?: number;
  } {
    return {
      doc: hit.documentTitle,
      page: hit.filePath ? null : hit.page,
      snippet: hit.content.slice(0, 400),
      score: hit.score,
      ...(hit.filePath ? { file: hit.filePath } : {}),
      ...(hit.startLine ? { line: hit.startLine } : {}),
    };
  }
}
