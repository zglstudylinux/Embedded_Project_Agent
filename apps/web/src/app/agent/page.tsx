'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Bot,
  ChevronDown,
  ChevronRight,
  FileCode2,
  GraduationCap,
  Loader2,
  PanelRight,
  Square,
  Wrench,
} from 'lucide-react';
import type { AgentEvent, AgentMode, Citation, TodoItem } from '@ep/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api-client';
import { streamChat } from '@/lib/sse-client';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  citations?: Citation[];
}

interface ToolCall {
  id: string;
  name: string;
  payload: unknown;
  result?: unknown;
  durationMs?: number;
}

interface FileNode {
  path: string;
  size: number;
}

const SUGGESTIONS = [
  'ESP32-C3 驱动 ST7789 显示温湿度',
  '帮我分析这块板子的 GPIO 分配',
  'SPI 通信乱码怎么排查',
  '从零讲清楚 FreeRTOS 任务调度',
];

export default function AgentPage() {
  return (
    <Suspense fallback={<AgentLoading />}>
      <AgentWorkspace />
    </Suspense>
  );
}

function AgentLoading() {
  return (
    <div className="flex h-[calc(100dvh-4rem)] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      加载工作台…
    </div>
  );
}

function AgentWorkspace() {
  const searchParams = useSearchParams();
  const projectSlug = searchParams.get('project');

  const [mode, setMode] = useState<AgentMode>('engineering');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [files, setFiles] = useState<FileNode[]>([]);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPanel, setShowPanel] = useState(true);
  const [expandedTool, setExpandedTool] = useState<string | null>(null);
  const [projectContext, setProjectContext] = useState<string | null>(null);
  const [projectDatasetIds, setProjectDatasetIds] = useState<string[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const conversationIdRef = useRef<string>(crypto.randomUUID());

  // 带项目上下文进入时，拉取注入信息
  useEffect(() => {
    if (!projectSlug) return;

    void (async () => {
      try {
        const context = await api.post<{
          systemContext: string;
          kbTags: string[];
        }>(`/showcase-projects/${projectSlug}/context`);

        setProjectContext(context.systemContext);
        setProjectDatasetIds(context.kbTags);
      } catch {
        // 上下文加载失败不阻塞使用
      }
    })();
  }, [projectSlug]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, toolCalls]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleEvent = useCallback((event: AgentEvent) => {
    switch (event.type) {
      case 'message.delta':
        setMessages((prev) => {
          const last = prev.at(-1);
          if (last?.role !== 'assistant') return prev;
          return [...prev.slice(0, -1), { ...last, content: last.content + event.delta }];
        });
        break;

      case 'reasoning.delta':
        setMessages((prev) => {
          const last = prev.at(-1);
          if (last?.role !== 'assistant') return prev;
          return [
            ...prev.slice(0, -1),
            { ...last, reasoning: (last.reasoning ?? '') + event.delta },
          ];
        });
        break;

      case 'tool.call':
        setToolCalls((prev) => [
          ...prev,
          { id: event.id, name: event.name, payload: event.payload },
        ]);
        break;

      case 'tool.result':
        setToolCalls((prev) =>
          prev.map((call) =>
            call.id === event.id
              ? { ...call, result: event.payload, durationMs: event.durationMs }
              : call,
          ),
        );
        break;

      case 'artifact.update':
        setFiles((prev) => {
          const exists = prev.some((f) => f.path === event.path);
          if (event.op === 'delete') return prev.filter((f) => f.path !== event.path);
          if (exists) return prev;
          return [...prev, { path: event.path, size: 0 }];
        });
        break;

      case 'todo.update':
        setTodos(event.items);
        break;

      case 'citation':
        setCitations((prev) => {
          const seen = new Set(prev.map((c) => `${c.doc}:${c.page ?? ''}`));
          return [...prev, ...event.items.filter((c) => !seen.has(`${c.doc}:${c.page ?? ''}`))];
        });
        break;

      case 'run.end':
        setStreaming(false);
        if (event.status === 'error') setError(event.error ?? '执行出错');
        break;

      default:
        break;
    }
  }, []);

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || streaming) return;

    setInput('');
    setError(null);
    setStreaming(true);
    setToolCalls([]);
    setTodos([]);
    setFiles([]);
    setCitations([]);

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
    };
    const assistantMessage: Message = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
    };

    const history = [...messages, userMessage];
    setMessages([...history, assistantMessage]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      // 换取 5 分钟短时 token
      const { token } = await api.post<{ token: string }>('/agent/token');

      await streamChat({
        runId: crypto.randomUUID(),
        conversationId: conversationIdRef.current,
        messages: history.map((m) => ({ role: m.role, content: m.content })),
        mode,
        token,
        signal: controller.signal,
        ...(projectContext ? { projectContext } : {}),
        ...(projectDatasetIds.length > 0 ? { datasetIds: projectDatasetIds } : {}),
        onEvent: handleEvent,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(err instanceof Error ? err.message : '请求失败');
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  function reset() {
    abortRef.current?.abort();
    conversationIdRef.current = crypto.randomUUID();
    setMessages([]);
    setToolCalls([]);
    setTodos([]);
    setFiles([]);
    setCitations([]);
    setError(null);
    setStreaming(false);
  }

  return (
    <div className="flex h-[calc(100dvh-4rem)] overflow-hidden">
      {/* 左侧：模式与会话 */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border/60 bg-card/20 lg:flex">
        <div className="p-3">
          <Button variant="outline" className="w-full justify-start" onClick={reset}>
            <Bot className="size-4" />
            新建会话
          </Button>
        </div>

        <div className="px-3 pb-2">
          <p className="px-2 pb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            工作模式
          </p>
          <div className="space-y-1">
            {(
              [
                {
                  key: 'engineering',
                  label: '工程模式',
                  desc: '交付可运行工程',
                  icon: Wrench,
                },
                {
                  key: 'teaching',
                  label: '教学模式',
                  desc: '带着你从底层学',
                  icon: GraduationCap,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setMode(item.key)}
                  className={cn(
                    'w-full rounded-md px-3 py-2 text-left transition-colors',
                    mode === item.key
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-secondary/60',
                  )}
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Icon className="size-3.5" />
                    {item.label}
                  </span>
                  <span className="mt-0.5 block pl-5 text-[11px] opacity-70">
                    {item.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {todos.length > 0 && (
          <div className="border-t border-border/60 px-3 py-3">
            <p className="px-2 pb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              任务进度
            </p>
            <ul className="space-y-1.5">
              {todos.map((todo) => (
                <li key={todo.id} className="flex items-start gap-2 px-2 text-xs">
                  <span
                    className={cn(
                      'mt-1 size-1.5 shrink-0 rounded-full',
                      todo.status === 'completed'
                        ? 'bg-primary'
                        : todo.status === 'in_progress'
                          ? 'bg-copper'
                          : 'bg-muted-foreground/40',
                    )}
                  />
                  <span
                    className={cn(
                      'leading-relaxed',
                      todo.status === 'completed'
                        ? 'text-muted-foreground/60 line-through'
                        : 'text-muted-foreground',
                    )}
                  >
                    {todo.content}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-auto border-t border-border/60 p-3">
          <p className="px-2 font-mono text-[10px] leading-relaxed text-muted-foreground/70">
            模型凭证由你在设置页配置
          </p>
        </div>
      </aside>

      {/* 中间：对话 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-4">
          <Badge variant="secondary" className="font-mono text-[10px]">
            {mode === 'engineering' ? 'ENGINEERING' : 'TEACHING'}
          </Badge>
          <span className="truncate text-sm text-muted-foreground">
            {messages.length > 0 ? '进行中' : '新会话'}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto xl:hidden"
            onClick={() => setShowPanel((v) => !v)}
            aria-label="切换产物面板"
          >
            <PanelRight />
          </Button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Bot className="size-7" />
              </div>
              <h1 className="mt-5 text-xl font-semibold">嵌入式项目 Agent</h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                描述你要做的功能，或者直接问开发板上的引脚定义。它会结合原理图、芯片手册与项目源码回答，并标注来源。
              </p>

              <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="rounded-lg border border-border bg-card/60 px-4 py-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
              {messages.map((m) =>
                m.role === 'user' ? (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="flex gap-3">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Bot className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-3">
                      {m.reasoning && (
                        <details className="rounded-lg border border-border/60 bg-card/40 px-3 py-2">
                          <summary className="cursor-pointer text-xs text-muted-foreground">
                            思考过程
                          </summary>
                          <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground/80">
                            {m.reasoning}
                          </p>
                        </details>
                      )}

                      {m.content ? (
                        <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                          {m.content}
                        </div>
                      ) : (
                        !m.reasoning && (
                          <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="size-3.5 animate-spin" />
                            正在思考…
                          </span>
                        )
                      )}

                      {m.citations && m.citations.length > 0 && (
                        <div className="space-y-1.5 border-l-2 border-primary/30 pl-3">
                          {m.citations.map((c, i) => (
                            <div key={`${c.doc}-${i}`} className="text-xs text-muted-foreground">
                              <span className="font-mono text-primary">
                                [{i + 1}] {c.doc}
                                {c.page ? ` p.${c.page}` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )}

              {toolCalls.length > 0 && (
                <div className="ml-10 space-y-1.5">
                  {toolCalls.map((call) => (
                    <div
                      key={call.id}
                      className="rounded-lg border border-border/60 bg-card/40 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTool((prev) => (prev === call.id ? null : call.id))
                        }
                        className="flex w-full items-center gap-2 px-3 py-2 text-left"
                      >
                        {expandedTool === call.id ? (
                          <ChevronDown className="size-3.5 shrink-0" />
                        ) : (
                          <ChevronRight className="size-3.5 shrink-0" />
                        )}
                        <Wrench className="size-3.5 shrink-0 text-primary" />
                        <span className="font-mono text-muted-foreground">{call.name}</span>
                        {call.result === undefined ? (
                          <Loader2 className="ml-auto size-3 animate-spin text-primary" />
                        ) : (
                          <span className="ml-auto font-mono text-[10px] text-muted-foreground/60">
                            {call.durationMs ?? 0}ms
                          </span>
                        )}
                      </button>
                      {expandedTool === call.id && (
                        <pre className="max-h-60 overflow-auto border-t border-border/60 px-3 py-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
                          {JSON.stringify(
                            { input: call.payload, output: call.result },
                            null,
                            2,
                          )}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {error && (
                <div className="ml-10 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-border/60 p-4">
          <div className="mx-auto max-w-3xl">
            <div className="relative rounded-xl border border-border bg-card focus-within:border-primary/50">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                rows={2}
                placeholder="描述你的需求，例如：ESP32-C3 驱动 ST7789 显示温湿度…"
                className="w-full resize-none bg-transparent px-4 py-3 pr-24 text-sm outline-none placeholder:text-muted-foreground/60"
              />
              <div className="absolute bottom-2.5 right-2.5">
                {streaming ? (
                  <Button size="sm" variant="secondary" onClick={stop}>
                    <Square className="size-3.5" />
                    停止
                  </Button>
                ) : (
                  <Button
                    size="icon"
                    onClick={() => void send()}
                    disabled={!input.trim()}
                    aria-label="发送"
                  >
                    <ArrowUp />
                  </Button>
                )}
              </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-muted-foreground/60">
              回答可能包含错误，请结合原理图与实测验证 · Enter 发送，Shift+Enter 换行
            </p>
          </div>
        </div>
      </div>

      {/* 右侧：产物 + 引用 */}
      {showPanel && (
        <aside className="hidden w-72 shrink-0 flex-col border-l border-border/60 bg-card/20 xl:flex">
          <div className="flex h-12 items-center gap-2 border-b border-border/60 px-4">
            <FileCode2 className="size-4 text-muted-foreground" />
            <span className="text-sm font-medium">工程文件</span>
            <span className="ml-auto font-mono text-[10px] text-muted-foreground">
              {files.length}
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {files.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground/60">
                Agent 写入文件后会显示在这里
              </p>
            ) : (
              files.map((file) => (
                <div
                  key={file.path}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5"
                >
                  <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">
                    {file.path}
                  </span>
                </div>
              ))
            )}
          </div>

          {citations.length > 0 && (
            <div className="max-h-56 shrink-0 overflow-y-auto border-t border-border/60 p-3">
              <p className="px-1 pb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                引用来源
              </p>
              <ul className="space-y-2">
                {citations.map((c, i) => (
                  <li key={`${c.doc}-${i}`} className="text-[11px] leading-relaxed">
                    <span className="font-mono text-primary">
                      [{i + 1}] {c.doc}
                      {c.page ? ` p.${c.page}` : ''}
                    </span>
                    {c.snippet && (
                      <p className="mt-0.5 line-clamp-2 text-muted-foreground/70">
                        {c.snippet}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t border-border/60 p-3">
            <Button variant="outline" size="sm" className="w-full" disabled={files.length === 0}>
              <Wrench className="size-3.5" />
              导出工程 zip
            </Button>
          </div>
        </aside>
      )}
    </div>
  );
}
