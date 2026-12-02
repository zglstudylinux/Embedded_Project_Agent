'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface KnowledgeBase {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  ragflowDatasetId: string;
}

interface Document {
  id: string;
  title: string;
  kind: string;
  status: 'pending' | 'uploading' | 'parsing' | 'ready' | 'failed';
  fileName: string;
  sizeBytes: number;
  chunkCount: number | null;
  errorMessage: string | null;
  tags: string[];
  createdAt: string;
  knowledgeBase: { slug: string; name: string };
}

const KIND_OPTIONS = [
  { value: 'datasheet', label: '芯片数据手册' },
  { value: 'schematic', label: '原理图' },
  { value: 'manual', label: '参考手册' },
  { value: 'source_code', label: '项目源码（zip）' },
  { value: 'project_doc', label: '项目文档' },
  { value: 'other', label: '其他' },
] as const;

const STATUS_META = {
  pending: { label: '待处理', className: 'text-muted-foreground', icon: Clock },
  uploading: { label: '上传中', className: 'text-copper', icon: Loader2 },
  parsing: { label: '解析中', className: 'text-copper', icon: Loader2 },
  ready: { label: '已就绪', className: 'text-primary', icon: CheckCircle2 },
  failed: { label: '失败', className: 'text-destructive', icon: AlertCircle },
} as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 知识库文档管理 */
export function KnowledgeManager() {
  const [bases, setBases] = useState<KnowledgeBase[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<{ ok: boolean; message: string } | null>(null);

  const [kbSlug, setKbSlug] = useState('kb-official-hardware');
  const [kind, setKind] = useState('datasheet');
  const [tags, setTags] = useState('');
  const [uploadResult, setUploadResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [baseList, docList] = await Promise.all([
        api.get<KnowledgeBase[]>('/admin/knowledge/bases'),
        api.get<Document[]>('/admin/knowledge/documents'),
      ]);
      setBases(baseList);
      setDocuments(docList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void (async () => {
      try {
        const result = await api.get<{ ok: boolean; message: string }>(
          '/admin/knowledge/health',
        );
        setHealth(result);
      } catch {
        setHealth({ ok: false, message: 'RAGFlow 不可达' });
      }
    })();
  }, [load]);

  async function upload(files: FileList | null) {
    if (!files?.[0]) return;

    setUploading(true);
    setError(null);
    setUploadResult(null);

    try {
      const form = new FormData();
      form.append('file', files[0]);
      form.append('kb', kbSlug);
      form.append('kind', kind);
      if (tags.trim()) form.append('tags', tags.trim());

      const result = await api.upload<{
        status: string;
        indexed?: { files: number; chunks: number; skipped: number };
      }>('/admin/knowledge/documents', form);

      setUploadResult(
        result.indexed
          ? `已切块入库：${result.indexed.files} 个文件 → ${result.indexed.chunks} 个代码块，正在解析`
          : '已上传，正在解析',
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '上传失败');
    } finally {
      setUploading(false);
    }
  }

  async function refreshStatus(id: string) {
    try {
      await api.post(`/admin/knowledge/documents/${id}/reindex`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败');
    }
  }

  async function remove(id: string) {
    if (!confirm('确定删除？会同时从 RAGFlow 移除索引。')) return;
    try {
      await api.delete(`/admin/knowledge/documents/${id}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败');
    }
  }

  return (
    <div className="space-y-6">
      {/* RAGFlow 状态 */}
      {health && (
        <div
          className={cn(
            'flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm',
            health.ok
              ? 'border-primary/30 bg-primary/5 text-primary'
              : 'border-destructive/30 bg-destructive/10 text-destructive',
          )}
        >
          {health.ok ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertCircle className="size-4 shrink-0" />
          )}
          RAGFlow：{health.message}
        </div>
      )}

      {/* 上传区 */}
      <div className="rounded-xl border border-border bg-card/40 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="kb" className="text-xs font-medium text-muted-foreground">
              知识库
            </label>
            <select
              id="kb"
              value={kbSlug}
              onChange={(e) => setKbSlug(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-primary/60"
            >
              {bases.map((base) => (
                <option key={base.slug} value={base.slug}>
                  {base.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="kind" className="text-xs font-medium text-muted-foreground">
              资料类型
            </label>
            <select
              id="kind"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-primary/60"
            >
              {KIND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tags" className="text-xs font-medium text-muted-foreground">
              标签（逗号分隔）
            </label>
            <input
              id="tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="esp32-c3, devkit"
              className="mt-1.5 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-primary/60"
            />
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:bg-card">
          <input
            type="file"
            accept=".pdf,.zip,.md,.txt,.docx,.doc"
            className="hidden"
            onChange={(e) => void upload(e.target.files)}
            disabled={uploading}
          />
          {uploading ? (
            <>
              <Loader2 className="size-4 animate-spin text-primary" />
              正在处理（PDF 解析或源码切块）…
            </>
          ) : (
            <>
              <Upload className="size-4" />
              选择文件：PDF / zip 源码包 / Markdown
            </>
          )}
        </label>

        {uploadResult && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-primary">
            <CheckCircle2 className="size-3.5" />
            {uploadResult}
          </p>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* 文档列表 */}
      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-muted-foreground">
            已入库文档（{documents.length}）
          </h3>
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-3.5" />
            刷新
          </Button>
        </div>

        {loading ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            加载中…
          </div>
        ) : documents.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            还没有文档。上传原理图、芯片手册或源码包开始建库。
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {documents.map((doc) => {
              const statusMeta = STATUS_META[doc.status];
              const StatusIcon = statusMeta.icon;

              return (
                <li
                  key={doc.id}
                  className="flex items-start gap-3 rounded-lg border border-border bg-card p-3.5"
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                    <FileText className="size-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium">{doc.title}</span>
                      <span className={cn('inline-flex items-center gap-1 text-[11px]', statusMeta.className)}>
                        <StatusIcon
                          className={cn(
                            'size-3',
                            (doc.status === 'parsing' || doc.status === 'uploading') && 'animate-spin',
                          )}
                        />
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="font-mono">{doc.knowledgeBase.name}</span>
                      <span>{formatBytes(doc.sizeBytes)}</span>
                      {doc.chunkCount !== null && <span>{doc.chunkCount} 块</span>}
                      {doc.tags.length > 0 && (
                        <span className="font-mono opacity-70">{doc.tags.join(', ')}</span>
                      )}
                    </div>

                    {doc.errorMessage && (
                      <p className="mt-1.5 text-[11px] text-destructive">{doc.errorMessage}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void refreshStatus(doc.id)}
                      aria-label="重新解析"
                      className="text-muted-foreground"
                    >
                      <RefreshCw />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void remove(doc.id)}
                      aria-label="删除"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
