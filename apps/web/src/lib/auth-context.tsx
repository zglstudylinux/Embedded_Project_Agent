'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, getAccessToken, setAccessToken } from '@/lib/api-client';

export interface CurrentUser {
  id: string;
  phone: string;
  nickname: string | null;
  role: 'user' | 'admin';
}

interface AuthState {
  user: CurrentUser | null;
  /** 首次会话恢复是否已完成（避免守卫在恢复过程中误判未登录） */
  ready: boolean;
  loading: boolean;
  login: (phone: string, password: string) => Promise<void>;
  register: (params: {
    phone: string;
    code: string;
    password: string;
    nickname?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const initialized = useRef(false);

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.get<CurrentUser>('/users/me');
      setUser(me);
    } catch {
      setUser(null);
      setAccessToken(null);
    }
  }, []);

  // 首次挂载：尝试用 refresh cookie 恢复会话
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    void (async () => {
      try {
        // 有 sessionStorage token 或 refresh cookie 时尝试恢复
        if (getAccessToken()) {
          await refreshUser();
        } else {
          // 无 token：用 refresh cookie 换新的
          const response = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          });

          if (response.ok) {
            const data = (await response.json()) as { accessToken?: string };
            if (data.accessToken) {
              setAccessToken(data.accessToken);
              await refreshUser();
            }
          }
        }
      } catch {
        // 恢复失败视为未登录
      } finally {
        setReady(true);
      }
    })();
  }, [refreshUser]);

  const login = useCallback(
    async (phone: string, password: string) => {
      setLoading(true);
      try {
        const result = await api.post<{ accessToken: string }>('/auth/login', {
          phone,
          password,
        });
        setAccessToken(result.accessToken);
        await refreshUser();
      } finally {
        setLoading(false);
      }
    },
    [refreshUser],
  );

  const register = useCallback(
    async (params: { phone: string; code: string; password: string; nickname?: string }) => {
      setLoading(true);
      try {
        const result = await api.post<{ accessToken: string }>('/auth/register', params);
        setAccessToken(result.accessToken);
        await refreshUser();
      } finally {
        setLoading(false);
      }
    },
    [refreshUser],
  );

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, loading, login, register, logout, refreshUser }),
    [user, ready, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return context;
}
