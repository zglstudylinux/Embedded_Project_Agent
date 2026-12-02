import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';

/**
 * Embedding 服务：把文本转成向量。
 *
 * 设计取舍：
 * - 支持接入外部 embedding API（智谱 / SiliconFlow / OpenAI 兼容）
 * - 未配置时降级为「确定性哈希向量」——不是语义向量，但能保证
 *   完全相同或高度重叠的文本有高相似度，配合 pg_trgm 关键词检索够用
 * - 向量维度固定 1024，切换模型时需重建索引
 */
export const EMBEDDING_DIM = 1024;

export interface EmbeddingProvider {
  embed(texts: string[]): Promise<number[][]>;
  readonly name: string;
}

/** 外部 API 的 OpenAI 兼容 embedding */
class ApiEmbeddingProvider implements EmbeddingProvider {
  readonly name: string;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
  ) {
    this.name = `api:${model}`;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const response = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        input: texts,
        dimensions: EMBEDDING_DIM,
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`Embedding API 失败：${response.status} ${text.slice(0, 200)}`);
    }

    const data = (await response.json()) as {
      data?: Array<{ embedding: number[]; index: number }>;
    };

    const items = data.data ?? [];
    if (items.length !== texts.length) {
      throw new Error('Embedding API 返回数量不匹配');
    }

    // 按 index 排序，保证与输入顺序一致
    return items
      .sort((a, b) => a.index - b.index)
      .map((item) => normalize(item.embedding));
  }
}

/**
 * 本地确定性向量：字符 n-gram 哈希 + 词频加权。
 *
 * 不是语义模型，但对「型号、引脚名、函数名、寄存器名」这类
 * 嵌入式场景的高频查询，召回效果可接受且零成本、零延迟。
 */
class LocalHashEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'local:hash-ngram';

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.embedOne(text));
  }

  private embedOne(text: string): number[] {
    const vector = new Array<number>(EMBEDDING_DIM).fill(0);
    const normalized = text.toLowerCase();

    // 2-gram 与 3-gram（对中文和英文混排都有效）
    for (const n of [2, 3]) {
      for (let i = 0; i + n <= normalized.length; i += 1) {
        const gram = normalized.slice(i, i + n);
        if (/^\s+$/.test(gram)) continue;

        const hash = createHash('md5').update(gram).digest();
        const index = hash.readUInt32BE(0) % EMBEDDING_DIM;
        const sign = (hash[4] ?? 0) % 2 === 0 ? 1 : -1;
        // 长 gram 权重略高
        vector[index] = (vector[index] ?? 0) + sign * n;
      }
    }

    return normalize(vector);
  }
}

function normalize(vector: number[]): number[] {
  let norm = 0;
  for (const value of vector) norm += value * value;
  norm = Math.sqrt(norm);

  if (norm === 0) return vector;
  return vector.map((value) => value / norm);
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly provider: EmbeddingProvider;

  constructor() {
    const baseUrl = process.env.EMBEDDING_BASE_URL;
    const apiKey = process.env.EMBEDDING_API_KEY;
    const model = process.env.EMBEDDING_MODEL;

    if (baseUrl && apiKey && model) {
      this.provider = new ApiEmbeddingProvider(baseUrl, apiKey, model);
      this.logger.log(`Embedding 使用外部 API：${model}`);
    } else {
      this.provider = new LocalHashEmbeddingProvider();
      this.logger.warn(
        '未配置 EMBEDDING_BASE_URL/API_KEY/MODEL，降级为本地哈希向量（关键词级效果）',
      );
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    return this.provider.embed(texts);
  }

  async embedOne(text: string): Promise<number[]> {
    const [vector] = await this.embed([text]);
    return vector ?? new Array<number>(EMBEDDING_DIM).fill(0);
  }

  get providerName(): string {
    return this.provider.name;
  }
}
