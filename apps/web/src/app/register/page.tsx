'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, Loader2, Phone, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/layout/logo';
import { api, ApiError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';

type Step = 'phone' | 'verify' | 'password';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const phoneValid = /^1[3-9]\d{9}$/.test(phone);
  const passwordValid = password.length >= 8 && /[a-zA-Z]/.test(password) && /\d/.test(password);

  async function sendCode() {
    if (!phoneValid) {
      setError('请输入有效的手机号');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api.post('/auth/sms/send', { phone, purpose: 'register' });
      setStep('verify');
      setCooldown(60);
      const timer = setInterval(() => {
        setCooldown((c) => {
          if (c <= 1) {
            clearInterval(timer);
            return 0;
          }
          return c - 1;
        });
      }, 1000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '发送失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (step === 'phone') {
      await sendCode();
      return;
    }

    if (step === 'verify') {
      if (code.length !== 6) {
        setError('请输入 6 位验证码');
        return;
      }
      setStep('password');
      return;
    }

    if (!passwordValid) {
      setError('密码至少 8 位，需包含字母和数字');
      return;
    }
    if (password !== confirm) {
      setError('两次输入的密码不一致');
      return;
    }

    setLoading(true);
    try {
      await register({ phone, code, password });
      router.push('/agent');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '注册失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-16">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-20" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 size-[480px] -translate-x-1/2 rounded-full bg-primary/8 blur-[120px]" />

      <div className="relative w-full max-w-md">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          返回首页
        </Link>

        <div className="rounded-2xl border border-border bg-card/80 p-8 backdrop-blur">
          <div className="flex items-center gap-2.5 text-primary">
            <Logo size={26} />
            <span className="text-sm font-medium text-muted-foreground">创建账号</span>
          </div>

          <h1 className="mt-5 text-2xl font-semibold tracking-tight">
            {step === 'phone' && '用手机号注册'}
            {step === 'verify' && '输入验证码'}
            {step === 'password' && '设置登录密码'}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {step === 'phone' && '注册后即可使用学习路线、项目、八股文、面试题与 Agent 全套功能。'}
            {step === 'verify' && `验证码已发送至 ${phone.slice(0, 3)}****${phone.slice(-4)}`}
            {step === 'password' && '密码至少 8 位，需包含字母和数字。'}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {step === 'phone' && (
              <div>
                <label htmlFor="phone" className="text-sm font-medium">
                  手机号
                </label>
                <div className="relative mt-2">
                  <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="请输入 11 位手机号"
                    className="h-11 w-full rounded-md border border-input bg-background pl-10 pr-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>
            )}

            {step === 'verify' && (
              <div>
                <label htmlFor="code" className="text-sm font-medium">
                  验证码
                </label>
                <div className="mt-2 flex gap-2">
                  <div className="relative flex-1">
                    <ShieldCheck className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="code"
                      inputMode="numeric"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6 位数字"
                      className="h-11 w-full rounded-md border border-input bg-background pl-10 pr-3 font-mono text-sm tracking-[0.3em] outline-none transition-colors placeholder:tracking-normal placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 shrink-0"
                    disabled={cooldown > 0}
                    onClick={sendCode}
                  >
                    {cooldown > 0 ? `${cooldown}s` : '重新发送'}
                  </Button>
                </div>
              </div>
            )}

            {step === 'password' && (
              <>
                <div>
                  <label htmlFor="password" className="text-sm font-medium">
                    密码
                  </label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="至少 8 位，含字母和数字"
                    className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label htmlFor="confirm" className="text-sm font-medium">
                    确认密码
                  </label>
                  <input
                    id="confirm"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="再次输入密码"
                    className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </>
            )}

            {error && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={loading || (step === 'phone' && !phoneValid)}
            >
              {loading && <Loader2 className="animate-spin" />}
              {step === 'phone' && '获取验证码'}
              {step === 'verify' && '下一步'}
              {step === 'password' && '完成注册'}
            </Button>

            {step !== 'phone' && (
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
              >
                返回上一步
              </button>
            )}
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            已有账号？
            <Link href="/login" className="ml-1 text-primary hover:underline">
              直接登录
            </Link>
          </p>
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground/70">
          注册即表示同意
          <Link href="/terms" className="mx-1 hover:text-foreground">
            服务条款
          </Link>
          与
          <Link href="/privacy" className="mx-1 hover:text-foreground">
            隐私政策
          </Link>
        </p>
      </div>
    </div>
  );
}
