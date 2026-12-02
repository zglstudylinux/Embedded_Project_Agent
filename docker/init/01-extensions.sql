-- 内容检索：中文子串搜索依赖 pg_trgm
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- 向量检索（M3 若自建向量库时启用）
CREATE EXTENSION IF NOT EXISTS vector;
