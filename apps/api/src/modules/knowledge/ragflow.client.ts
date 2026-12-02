/**
 * RAGFlow 客户端：知识库管理 + 检索。
 * 只做薄封装，解析/切块/向量化全部交给 RAGFlow。
 */
import { Injectable, Logger } from '@nestjs/common';

export interface RagflowRetrievalChunk {
  id: string;
  content: string;
  document_id: string;
  document_keyword: string;
  similarity: number;
  positions?: number[][];
  term_similarity?: number;
  vector_similarity?: number;
}

export interface RagflowDataset {
  id: string;
  name: string;
  document_count?: number;
  chunk_count?: number;
}

@Injectable()
export class RagflowClient {
  private readonly logger = new Logger(RagflowClient.name);
  private readonly baseUrl = process.env.RAGFLOW_BASE_URL ?? 'http://127.0.0.1:9380';
  private readonly apiKey = process.env.RAGFLOW_API_KEY ?? '';

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  private async request<T>(
    path: string,
    init?: RequestInit,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      ...init,
      headers: { ...this.headers(), ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`RAGFlow ${path} 失败：${response.status} ${text.slice(0, 200)}`);
    }

    return (await response.json()) as T;
  }

  /** 健康检查：RAGFlow 是否可达 */
  async health(): Promise<{ ok: boolean; message: string }> {
    try {
      await this.request('/api/v1/datasets?page=1&page_size=1');
      return { ok: true, message: 'RAGFlow 可达' };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'RAGFlow 不可达',
      };
    }
  }

  async listDatasets(): Promise<RagflowDataset[]> {
    const result = await this.request<{ data?: RagflowDataset[] }>(
      '/api/v1/datasets?page=1&page_size=100',
    );
    return result.data ?? [];
  }

  async createDataset(params: {
    name: string;
    description?: string;
    embeddingModel: string;
  }): Promise<RagflowDataset> {
    const result = await this.request<{ data?: RagflowDataset }>('/api/v1/datasets', {
      method: 'POST',
      body: JSON.stringify({
        name: params.name,
        description: params.description ?? '',
        parse_type: 1,
        parser_id: 'naive',
        embedding_model: params.embeddingModel,
        permission: 'me',
      }),
    });

    if (!result.data?.id) throw new Error('创建 RAGFlow 知识库失败');
    return result.data;
  }

  /** 上传文档（multipart） */
  async uploadDocument(params: {
    datasetId: string;
    fileName: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<{ id: string; name: string }> {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
    form.append('file', blob, params.fileName);

    const response = await fetch(
      `${this.baseUrl}/api/v1/datasets/${params.datasetId}/documents`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: AbortSignal.timeout(180_000),
      },
    );

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`上传到 RAGFlow 失败：${response.status} ${text.slice(0, 200)}`);
    }

    const result = (await response.json()) as { data?: Array<{ id: string; name: string }> };
    const doc = result.data?.[0];
    if (!doc) throw new Error('RAGFlow 未返回文档 ID');
    return doc;
  }

  /** 触发解析 */
  async startParsing(datasetId: string, documentIds: string[]): Promise<void> {
    await this.request(`/api/v1/datasets/${datasetId}/chunks`, {
      method: 'POST',
      body: JSON.stringify({ document_ids: documentIds }),
    });
  }

  /** 查询文档解析进度 */
  async getDocumentStatus(
    datasetId: string,
    documentId: string,
  ): Promise<{ status: string; chunkCount: number; progress: number; error?: string }> {
    const result = await this.request<{
      data?: {
        docs?: Array<{
          run?: string;
          chunk_count?: number;
          progress?: number;
          progress_msg?: string;
        }>;
      };
    }>(`/api/v1/datasets/${datasetId}/documents?id=${documentId}`);

    const doc = result.data?.docs?.[0];
    return {
      status: doc?.run ?? 'UNKNOWN',
      chunkCount: doc?.chunk_count ?? 0,
      progress: doc?.progress ?? 0,
      error: doc?.progress_msg,
    };
  }

  async deleteDocument(datasetId: string, documentIds: string[]): Promise<void> {
    await this.request(`/api/v1/datasets/${datasetId}/documents`, {
      method: 'DELETE',
      body: JSON.stringify({ ids: documentIds }),
    });
  }

  /** 检索：返回带定位信息的 chunk */
  async retrieve(params: {
    question: string;
    datasetIds: string[];
    topK?: number;
    similarityThreshold?: number;
    keywordsWeight?: number;
  }): Promise<RagflowRetrievalChunk[]> {
    const result = await this.request<{
      data?: { chunks?: RagflowRetrievalChunk[] };
    }>('/api/v1/retrieval', {
      method: 'POST',
      body: JSON.stringify({
        question: params.question,
        dataset_ids: params.datasetIds,
        page: 1,
        page_size: params.topK ?? 8,
        similarity_threshold: params.similarityThreshold ?? 0.2,
        keywords_similarity_weight: params.keywordsWeight ?? 0.7,
        highlight: false,
      }),
    });

    return result.data?.chunks ?? [];
  }

  /** 把 chunk 的 positions 转成可读引用 */
  static toCitation(chunk: RagflowRetrievalChunk): {
    doc: string;
    page: number | null;
    snippet: string;
    score: number;
  } {
    // RAGFlow positions 形如 [[page, x0, x1, top, bottom], ...]
    const first = chunk.positions?.[0];
    const page = Array.isArray(first) && typeof first[0] === 'number' && first[0] > 0
      ? first[0]
      : null;

    return {
      doc: chunk.document_keyword || chunk.document_id,
      page,
      snippet: chunk.content.slice(0, 400),
      score: chunk.similarity ?? 0,
    };
  }
}
