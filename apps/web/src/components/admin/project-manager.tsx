'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface Project {
  id: string;
  slug: string;
  title: string;
  summary: string;
  coverUrl: string | null;
  boardModel: string;
  mcu: string;
  tags: string[];
  specs: Record<string, string>;
  externalUrl: string | null;
  sourceZipUrl: string | null;
  kbTags: string[];
  featured: boolean;
  status: 'draft' | 'published' | 'archived';
  sortOrder: number;
}

interface FormState {
  slug: string;
  title: string;
  summary: string;
  boardModel: string;
  mcu: string;
  tags: string;
  externalUrl: string;
  sourceZipUrl: string;
  kbTags: string;
  coverUrl: string;
  featured: boolean;
}

const EMPTY_FORM: FormState = {
  slug: '',
  title: '',
  summary: '',
  boardModel: '',
  mcu: '',
  tags: '',
  externalUrl: '',
  sourceZipUrl: '',
  kbTags: '',
  coverUrl: '',
  featured: false,
};

function toForm(project: Project): FormState {
  return {
    slug: project.slug,
    title: project.title,
    summary: project.summary,
    boardModel: project.boardModel,
    mcu: project.mcu,
    tags: project.tags.join(', '),
    externalUrl: project.externalUrl ?? '',
    sourceZipUrl: project.sourceZipUrl ?? '',
    kbTags: project.kbTags.join(', '),
    coverUrl: project.coverUrl ?? '',
    featured: project.featured,
  };
}

function splitTags(value: string): string[] {
  return value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function ProjectManager() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setProjects(await api.get<Project[]>('/admin/projects'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startCreate() {
    setEditingSlug(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError(null);
  }

  function startEdit(project: Project) {
    setEditingSlug(project.slug);
    setForm(toForm(project));
    setShowForm(true);
    setError(null);
  }

  function reset() {
    setShowForm(false);
    setEditingSlug(null);
    setForm(EMPTY_FORM);
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      slug: form.slug,
      title: form.title,
      summary: form.summary,
      boardModel: form.boardModel,
      mcu: form.mcu,
      tags: splitTags(form.tags),
      kbTags: splitTags(form.kbTags),
      featured: form.featured,
      ...(form.externalUrl ? { externalUrl: form.externalUrl } : {}),
      ...(form.sourceZipUrl ? { sourceZipUrl: form.sourceZipUrl } : {}),
      ...(form.coverUrl ? { coverUrl: form.coverUrl } : {}),
    };

    try {
      if (editingSlug) {
        const { slug: _slug, ...rest } = payload;
        await api.patch(`/admin/projects/${editingSlug}`, rest);
      } else {
        await api.post('/admin/projects', payload);
      }
      reset();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function remove(slug: string) {
    if (!confirm(`确定删除项目「${slug}」？`)) return;
    try {
      await api.delete(`/admin/projects/${slug}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败');
    }
  }

  async function toggleStatus(project: Project) {
    try {
      await api.patch(`/admin/projects/${project.slug}`, {
        status: project.status === 'published' ? 'draft' : 'published',
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          项目展示页的数据源，同时为 Agent 提供板卡上下文。
        </p>
        <Button onClick={startCreate} size="sm">
          <Plus />
          新建项目
        </Button>
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={save}
          className="space-y-4 rounded-xl border border-border bg-card p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">
              {editingSlug ? `编辑：${editingSlug}` : '新建项目'}
            </h3>
            <Button type="button" variant="ghost" size="icon" onClick={reset} aria-label="关闭">
              <X />
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Slug（URL 标识）" required>
              <input
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="esp32-weather-station"
                required
                disabled={Boolean(editingSlug)}
                className={inputClass}
              />
            </Field>
            <Field label="项目标题" required>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="ESP32 桌面气象站"
                required
                className={inputClass}
              />
            </Field>
            <Field label="板卡型号" required>
              <input
                value={form.boardModel}
                onChange={(e) => setForm({ ...form, boardModel: e.target.value })}
                placeholder="DevKit-C3"
                required
                className={inputClass}
              />
            </Field>
            <Field label="MCU" required>
              <input
                value={form.mcu}
                onChange={(e) => setForm({ ...form, mcu: e.target.value })}
                placeholder="ESP32-C3"
                required
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="一句话摘要" required>
            <input
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="ST7789 彩屏 + SHT30 + 网络校时"
              required
              className={inputClass}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="技术标签（逗号分隔）">
              <input
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder="SPI, I2C, LVGL"
                className={inputClass}
              />
            </Field>
            <Field label="知识库标签（Agent 检索范围）">
              <input
                value={form.kbTags}
                onChange={(e) => setForm({ ...form, kbTags: e.target.value })}
                placeholder="esp32-c3, devkit"
                className={inputClass}
              />
            </Field>
            <Field label="购买/详情外链">
              <input
                value={form.externalUrl}
                onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                placeholder="https://shop.example.com/item/123"
                className={inputClass}
              />
            </Field>
            <Field label="源码包地址">
              <input
                value={form.sourceZipUrl}
                onChange={(e) => setForm({ ...form, sourceZipUrl: e.target.value })}
                placeholder="https://example.com/source.zip"
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="封面图 URL（留空则用渐变占位）">
            <input
              value={form.coverUrl}
              onChange={(e) => setForm({ ...form, coverUrl: e.target.value })}
              placeholder="/covers/project/esp32-weather.png"
              className={inputClass}
            />
          </Field>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.featured}
              onChange={(e) => setForm({ ...form, featured: e.target.checked })}
              className="size-4 rounded border-input"
            />
            首页精选
          </label>

          <div className="flex gap-2 pt-1">
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              保存
            </Button>
            <Button type="button" variant="ghost" onClick={reset}>
              取消
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          加载中…
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <Cpu className="mx-auto size-8 text-muted-foreground/50" />
          <p className="mt-3 text-sm text-muted-foreground">
            还没有项目。点击「新建项目」录入第一个开发板项目。
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{project.title}</span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {project.boardModel}
                  </Badge>
                  <Badge
                    variant={project.status === 'published' ? 'default' : 'secondary'}
                    className="text-[10px]"
                  >
                    {project.status === 'published' ? '已发布' : '草稿'}
                  </Badge>
                  {project.featured && (
                    <Badge variant="copper" className="text-[10px]">
                      精选
                    </Badge>
                  )}
                </div>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {project.summary}
                </p>
                <p className="mt-1 font-mono text-[10px] text-muted-foreground/60">
                  /projects/{project.slug}
                  {project.kbTags.length > 0 && ` · kb: ${project.kbTags.join(', ')}`}
                </p>
              </div>

              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => void toggleStatus(project)}
                  aria-label="切换发布状态"
                  className={
                    project.status === 'published' ? 'text-primary' : 'text-muted-foreground'
                  }
                >
                  <CheckCircle2 />
                </Button>
                {project.externalUrl && (
                  <Button variant="ghost" size="icon" asChild aria-label="打开外链">
                    <a
                      href={project.externalUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      <ExternalLink />
                    </a>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => startEdit(project)}
                  aria-label="编辑"
                  className="text-muted-foreground"
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => void remove(project.slug)}
                  aria-label="删除"
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const inputClass =
  'mt-1.5 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-primary/60';

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className={cn('text-xs font-medium text-muted-foreground', required && 'after:ml-0.5 after:text-destructive after:content-["*"]')}>
        {label}
      </span>
      {children}
    </label>
  );
}
