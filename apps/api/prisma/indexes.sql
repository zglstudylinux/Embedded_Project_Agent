-- ============================================================
-- 文档切块的检索索引
-- 需在 Prisma 迁移后手动执行（Prisma 不管理 pgvector/tsvector 索引）
-- 执行：pnpm db:indexes
-- ============================================================

-- 向量相似度索引（HNSW，余弦距离）
CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx
  ON document_chunks
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 全文检索索引（中文用 simple 配置 + pg_trgm 兜底）
CREATE INDEX IF NOT EXISTS document_chunks_tsv_idx
  ON document_chunks
  USING gin (tsv);

-- 中文子串匹配索引
CREATE INDEX IF NOT EXISTS document_chunks_content_trgm_idx
  ON document_chunks
  USING gin (content gin_trgm_ops);

-- 文件路径检索（"某函数在哪" 类查询）
CREATE INDEX IF NOT EXISTS document_chunks_file_path_idx
  ON document_chunks (file_path);

-- 自动维护 tsv 字段的触发器
CREATE OR REPLACE FUNCTION document_chunks_tsv_trigger() RETURNS trigger AS $$
BEGIN
  NEW.tsv := to_tsvector('simple', coalesce(NEW.content, ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS document_chunks_tsv_update ON document_chunks;
CREATE TRIGGER document_chunks_tsv_update
  BEFORE INSERT OR UPDATE ON document_chunks
  FOR EACH ROW
  EXECUTE FUNCTION document_chunks_tsv_trigger();
