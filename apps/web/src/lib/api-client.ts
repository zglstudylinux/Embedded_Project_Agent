/**
 * 前端 API 客户端：统一处理鉴权头、刷新、错误。
 *
 * Token 策略：
 * - Refresh Token：服务端 HttpOnly Cookie（JS 读不到，防 XSS 窃取）
 * - Access Token：sessionStorage（同标签页刷新可恢复）+ 内存缓存
 *   - 用 sessionStorage 而非 localStorage：关浏览器即清除
 *   - 真正的续期靠 refresh cookie，token 过期会自动换新
 */

const TOKEN_KEY = 'ep_access_token';

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;

  if (typeof window === 'undefined') return;

  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // 隐私模式下 sessionStorage 可能不可用，降级为纯内存
  }
}

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;

  if (typeof window === 'undefined') return null;

  try {
    const stored = sessionStorage.getItem(TOKEN_KEY);
    if (stored) accessToken = stored;
    return stored;
  } catch {
    return null;
  }
}

let refreshPromise: Promise<boolean> | null = null;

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

      setAccessToken(data.accessToken);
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
  const token = getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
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
        // class-validator 返回数组
        if (Array.isArray(value)) return value.join('；');
        return String(value);
      }
      if (typeof body === 'string' && body.length > 0 && body.length < 200) {
        return body;
      }
      if (response.status === 429) return '请求过于频繁，请稍后再试';
      if (response.status === 503) return '服务暂时不可用，请稍后重试';
      if (response.status >= 500) {
        return '服务端错误，请确认后端与数据库正常运行';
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
