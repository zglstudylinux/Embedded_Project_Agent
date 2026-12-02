'use client';

import { useState } from 'react';
import { CheckCircle2, FileUp, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface UploadResult {
  slug?: string;
  title?: string;
  status?: string;
  coverUrl?: string | null;
  total?: number;
  succeeded?: number;
  failed?: number;
  results?: Array<{ file: string; ok: boolean; message: string }>;
}

/** 拖拽上传 Markdown（支持批量与 zip） */
export function ContentUploader() {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;

    setUploading(true);
    setError(null);
    setResult(null);

    try {
      const form = new FormData();

      if (files.length === 1 && files[0]) {
        form.append('file', files[0]);
      } else {
        for (const file of Array.from(files)) form.append('files', file);
      }

      const response = await fetch('/api/content/admin/upload', {
        method: 'POST',
        body: form,
        credentials: 'include',
      });

      const data = (await response.json()) as UploadResult & { message?: string };

      if (!response.ok) {
        throw new Error(data.message ?? `上传失败（${response.status}）`);
      }

      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-4">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 transition-colors',
          dragging
            ? 'border-primary bg-primary/5'
            : 'border-border hover:border-primary/40 hover:bg-card/40',
        )}
      >
        <input
          type="file"
          accept=".md,.zip"
          multiple
          className="hidden"
          onChange={(e) => void upload(e.target.files)}
        />
        {uploading ? (
          <>
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">正在解析并生成封面…</p>
          </>
        ) : (
          <>
            <FileUp className="size-8 text-muted-foreground/60" />
            <div className="text-center">
              <p className="text-sm font-medium">拖拽 .md 文件到此处，或点击选择</p>
              <p className="mt-1 text-xs text-muted-foreground">
                支持单个 .md、多个 .md，或包含多个 .md 的 .zip 压缩包
              </p>
            </div>
          </>
        )}
      </label>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3">
          <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      {result && (
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-primary" />
            <p className="text-sm font-medium">
              {result.results
                ? `批量上传：成功 ${result.succeeded} / ${result.total}`
                : `${result.status === 'created' ? '已创建' : '已更新'}：${result.title}`}
            </p>
          </div>

          {result.results && (
            <ul className="mt-3 space-y-1.5">
              {result.results.map((item) => (
                <li key={item.file} className="flex items-start gap-2 text-xs">
                  {item.ok ? (
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  ) : (
                    <XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                  )}
                  <span className="font-mono text-muted-foreground">{item.file}</span>
                  <span className={item.ok ? 'text-muted-foreground' : 'text-destructive'}>
                    {item.message}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {result.coverUrl && (
            <div className="mt-3">
              <p className="mb-2 text-xs text-muted-foreground">自动生成的封面：</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={result.coverUrl}
                alt="封面预览"
                className="w-full max-w-sm rounded-lg border border-border"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
