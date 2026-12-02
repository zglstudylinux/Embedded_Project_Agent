/**
 * SSE 消费端：解析 Agent 的流式输出。
 *
 * 用 fetch + ReadableStream 而非 EventSource —— 因为需要携带
 * Authorization 头（EventSource 不支持自定义头）。
 */
import {
  type AgentEvent,
  type AgentMode,
  parseAgentEvent,
} from '@ep/contracts';

export interface ChatStreamOptions {
  runId: string;
  conversationId: string;
  messages: Array<{ role: string; content: string }>;
  mode: AgentMode;
  token: string;
  model?: string;
  credentialId?: string;
  projectContext?: string;
  datasetIds?: string[];
  signal?: AbortSignal;
  onEvent: (event: AgentEvent) => void;
}

/** 发起流式对话，逐事件回调 */
export async function streamChat(options: ChatStreamOptions): Promise<void> {
  const response = await fetch('/agent/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.token}`,
    },
    signal: options.signal,
    body: JSON.stringify({
      conversationId: options.conversationId,
      messages: options.messages,
      mode: options.mode,
      ...(options.model ? { model: options.model } : {}),
      ...(options.credentialId ? { credentialId: options.credentialId } : {}),
      ...(options.projectContext ? { projectContext: options.projectContext } : {}),
      ...(options.datasetIds?.length ? { datasetIds: options.datasetIds } : {}),
    }),
  });

  if (!response.ok) {
    let detail = `请求失败（${response.status}）`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // 忽略解析失败
    }
    throw new Error(detail);
  }

  if (!response.body) throw new Error('响应体为空');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // SSE 以空行分隔事件
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const dataLines = block
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim());

        if (dataLines.length === 0) continue;

        const event = parseAgentEvent(dataLines.join('\n'));
        if (event) options.onEvent(event);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
