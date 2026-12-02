/**
 * 前端 API 客户端：统一处理鉴权头、刷新、错误。
 *
 * Access Token 存内存（不落 localStorage，降低 XSS 影响）；
 * Refresh Token 由服务端 HttpOnly Cookie 管理。
 */

let accessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function tryRefresh(): Promise<boolean> {
  // 并发请求共享同一次刷新
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) return false;

      const data = (await response.json()) as { accessToken?: string };
      if (!data.accessToken) return false;

      accessToken = data.accessToken;
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retryOn401) {
    const refreshed = await tryRefresh();
    if (refreshed) return apiFetch<T>(path, init, false);
  }

  if (!response.ok) {
    // 先读 text 再尝试解析：response.json() 失败会消耗 body，
    // 之后 response.text() 会抛 "Body is unusable" 导致错误详情丢失
    const rawText = await response.text().catch(() => '');

    let body: unknown = null;
    if (rawText) {
      try {
        body = JSON.parse(rawText);
      } catch {
        body = rawText;
      }
    }

    const message = (() => {
      if (typeof body === 'object' && body !== null && 'message' in body) {
        const value = (body as { message: unknown }).message;
        return Array.isArray(value) ? value.join('；') : String(value);
      }
      // 纯文本错误体：直接展示（截断避免刷屏）
      if (typeof body === 'string' && body.length > 0 && body.length < 200) {
        return body;
      }
      // 后端未启动时 Next.js 代理返回 500 且 body 为空
      if (response.status >= 500) {
        return '后端服务不可用，请确认 API 服务已启动（端口 8000）';
      }
      return `请求失败（${response.status}）`;
    })();

    throw new ApiError(message, response.status, body);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, {
      method: 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  patch: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, {
      method: 'PATCH',
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) =>
    apiFetch<T>(path, { method: 'POST', body: form }),
};
