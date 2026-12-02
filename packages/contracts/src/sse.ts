/**
 * SSE 流式协议 —— 前后端唯一真源。
 *
 * 服务端（apps/agent）负责 emit，客户端（apps/web）负责 parse + render。
 * 任何协议变更必须同时通过 Zod schema 校验，避免前后端漂移。
 */
import { z } from 'zod';

/** 一次 run 的生命周期状态 */
export const runStatusSchema = z.enum(['completed', 'aborted', 'error']);
export type RunStatus = z.infer<typeof runStatusSchema>;

/** Agent 工作模式 */
export const agentModeSchema = z.enum(['engineering', 'teaching']);
export type AgentMode = z.infer<typeof agentModeSchema>;

/** 待办事项（任务拆解面板） */
export const todoItemSchema = z.object({
  id: z.string(),
  content: z.string(),
  status: z.enum(['pending', 'in_progress', 'completed']),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
});
export type TodoItem = z.infer<typeof todoItemSchema>;

/** 知识库引用（RAG 检索结果溯源） */
export const citationSchema = z.object({
  /** 文档展示名，如 "ESP32-C3 TRM.pdf" */
  doc: z.string(),
  /** 页码，RAGFlow positions[0]；源码类文档为 null */
  page: z.number().int().positive().nullable().default(null),
  /** 命中片段摘要 */
  snippet: z.string().default(''),
  /** 相似度 0~1 */
  score: z.number().min(0).max(1).optional(),
  /** 定位信息：PDF 用 page，源码用 file+line */
  file: z.string().optional(),
  line: z.number().int().positive().optional(),
});
export type Citation = z.infer<typeof citationSchema>;

/** 产物文件操作类型 */
export const artifactOpSchema = z.enum(['create', 'update', 'delete']);
export type ArtifactOp = z.infer<typeof artifactOpSchema>;

/** 工具调用的输入/输出载荷（宽类型，由各工具自行约定） */
const payloadSchema = z.unknown();

/** 所有 SSE 事件的联合类型 */
export const agentEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('run.start'), runId: z.string() }),
  z.object({ type: z.literal('message.delta'), delta: z.string() }),
  z.object({ type: z.literal('reasoning.delta'), delta: z.string() }),
  z.object({
    type: z.literal('tool.call'),
    id: z.string(),
    name: z.string(),
    payload: payloadSchema,
  }),
  z.object({
    type: z.literal('tool.result'),
    id: z.string(),
    name: z.string(),
    payload: payloadSchema,
    /** 工具执行耗时（毫秒） */
    durationMs: z.number().int().nonnegative().optional(),
  }),
  z.object({
    type: z.literal('artifact.update'),
    path: z.string(),
    op: artifactOpSchema,
    diff: z.string().optional(),
  }),
  z.object({ type: z.literal('todo.update'), items: z.array(todoItemSchema) }),
  z.object({ type: z.literal('citation'), items: z.array(citationSchema) }),
  z.object({
    type: z.literal('usage'),
    input: z.number().int().nonnegative(),
    output: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal('run.end'),
    status: runStatusSchema,
    error: z.string().optional(),
  }),
]);

export type AgentEvent = z.infer<typeof agentEventSchema>;
export type AgentEventType = AgentEvent['type'];

/** 解析单条 SSE data 行（容错：解析失败返回 null 而非抛错） */
export function parseAgentEvent(raw: string): AgentEvent | null {
  try {
    const json: unknown = JSON.parse(raw);
    const result = agentEventSchema.safeParse(json);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** 按事件类型收窄回调 */
export type EventHandler<T extends AgentEventType> = (
  event: Extract<AgentEvent, { type: T }>,
) => void;

/** 类型安全的事件分发器 */
export function dispatchAgentEvent(
  event: AgentEvent,
  handlers: { [K in AgentEventType]?: EventHandler<K> },
): void {
  const handler = handlers[event.type] as ((e: AgentEvent) => void) | undefined;
  handler?.(event);
}
