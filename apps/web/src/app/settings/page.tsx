'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Loader2, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api-client';

interface Credential {
  id: string;
  provider: string;
  providerName: string;
  label: string | null;
  keyHint: string;
  baseUrl: string | null;
  capabilities: string[];
  isDefault: boolean;
  lastUsedAt: string | null;
}

const PROVIDERS = [
  { id: 'deepseek', name: 'DeepSeek', hint: 'api.deepseek.com' },
  { id: 'zhipu', name: '智谱 GLM', hint: 'open.bigmodel.cn' },
  { id: 'moonshot', name: 'Moonshot', hint: 'api.moonshot.cn' },
  { id: 'qwen', name: '通义千问', hint: 'dashscope.aliyuncs.com' },
  { id: 'openai', name: 'OpenAI', hint: 'api.openai.com' },
  { id: 'custom', name: '自定义', hint: '需填 base_url' },
] as const;

export default function SettingsPage() {
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [provider, setProvider] = useState<string>('deepseek');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [label, setLabel] = useState('');

  async function load() {
    setLoading(true);
    try {
      const list = await api.get<Credential[]>('/credentials');
      setCredentials(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      await api.post('/credentials', {
        provider,
        apiKey,
        ...(label ? { label } : {}),
        ...(baseUrl ? { baseUrl } : {}),
        isDefault: credentials.length === 0,
      });
      setApiKey('');
      setLabel('');
      setBaseUrl('');
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('确定删除这个 API Key？删除后使用它的会话将无法继续。')) return;
    try {
      await api.delete(`/credentials/${id}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败');
    }
  }

  async function setDefault(id: string) {
    try {
      await api.patch(`/credentials/${id}`, { isDefault: true });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '设置失败');
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">模型凭证</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            填入你自己的大模型 API Key。密钥经 AES-256-GCM 信封加密后存储，
            平台不会回显明文，也不会上传到任何第三方。
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)} className="shrink-0">
          <Plus />
          添加
        </Button>
      </div>

      {error && (
        <p className="mt-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={create}
          className="mt-6 space-y-4 rounded-xl border border-border bg-card p-6"
        >
          <div>
            <label htmlFor="provider" className="text-sm font-medium">
              厂商
            </label>
            <select
              id="provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-primary/60"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.hint}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="apiKey" className="text-sm font-medium">
              API Key
            </label>
            <input
              id="apiKey"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              required
              minLength={8}
              className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 font-mono text-sm outline-none focus:border-primary/60"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              仅用于服务端调用模型，前端只显示尾号。
            </p>
          </div>

          {provider === 'custom' && (
            <div>
              <label htmlFor="baseUrl" className="text-sm font-medium">
                Base URL
              </label>
              <input
                id="baseUrl"
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://your-endpoint/v1"
                required
                className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 font-mono text-sm outline-none focus:border-primary/60"
              />
            </div>
          )}

          <div>
            <label htmlFor="label" className="text-sm font-medium">
              备注（可选）
            </label>
            <input
              id="label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="例如：个人账号"
              className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-primary/60"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              保存
            </Button>
            <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
              取消
            </Button>
          </div>
        </form>
      )}

      <div className="mt-8">
        <h2 className="text-sm font-medium text-muted-foreground">已配置</h2>

        {loading ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            加载中…
          </div>
        ) : credentials.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-border p-10 text-center">
            <KeyRound className="mx-auto size-8 text-muted-foreground/50" />
            <p className="mt-3 text-sm text-muted-foreground">
              还没有配置 API Key。添加后即可在 Agent 工作台使用。
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {credentials.map((cred) => (
              <li
                key={cred.id}
                className="flex items-center gap-4 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <KeyRound className="size-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{cred.providerName}</span>
                    {cred.label && (
                      <span className="text-xs text-muted-foreground">{cred.label}</span>
                    )}
                    {cred.isDefault && (
                      <Badge variant="default" className="text-[10px]">
                        默认
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                    <span>{cred.keyHint}</span>
                    {cred.capabilities.length > 0 && (
                      <span className="text-muted-foreground/60">
                        {cred.capabilities.join(' · ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 gap-1">
                  {!cred.isDefault && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDefault(cred.id)}
                    >
                      设为默认
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(cred.id)}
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
    </div>
  );
}
