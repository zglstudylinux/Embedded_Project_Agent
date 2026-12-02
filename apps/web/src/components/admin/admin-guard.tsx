'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';

/** 管理后台的客户端权限守卫：只有 admin 角色可进入 */
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();

  if (!ready) {
    return (
      <div className="mx-auto flex max-w-5xl items-center justify-center px-4 py-24 text-sm text-muted-foreground">
        正在验证权限…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <ShieldAlert className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-4 text-lg font-semibold">需要登录</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          管理后台仅限管理员访问，请先登录管理员账号。
        </p>
        <Button asChild className="mt-6">
          <Link href="/login">去登录</Link>
        </Button>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <ShieldAlert className="mx-auto size-10 text-destructive/60" />
        <h1 className="mt-4 text-lg font-semibold">权限不足</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          当前账号（{user.phone}）不是管理员，无法访问管理后台。
        </p>
        <Button variant="outline" asChild className="mt-6">
          <Link href="/">返回首页</Link>
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
