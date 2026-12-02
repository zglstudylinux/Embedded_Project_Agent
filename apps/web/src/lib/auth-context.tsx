'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAccessToken } from '@/lib/api-client';

export interface CurrentUser {
  id: string;
  phone: string;
  nickname: string | null;
  role: 'user' | 'admin';
}

interface AuthState {
  user: CurrentUser | null;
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

export function AuthProvider({
  initialUser,
  children,
}: {
  initialUser: CurrentUser | null;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<CurrentUser | null>(initialUser);
  const [loading, setLoading] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.get<CurrentUser>('/users/me');
      setUser(me);
    } catch {
      setUser(null);
    }
  }, []);

  const login = useCallback(async (phone: string, password: string) => {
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
  }, [refreshUser]);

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

  // 页面加载时尝试用 refresh cookie 恢复会话
  useEffect(() => {
    if (!initialUser) {
      void refreshUser();
    }
  }, [initialUser, refreshUser]);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return context;
}
