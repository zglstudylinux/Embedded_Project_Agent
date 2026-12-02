import Link from 'next/link';
import { ArrowRight, Github } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CtaSection() {
  return (
    <section className="relative overflow-hidden border-t border-border/40">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-20" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-[120px]" />

      <div className="relative mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 lg:py-28">
        <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          从今天开始，把碎片知识串成完整能力
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-pretty text-muted-foreground">
          手机号注册即可使用全部功能。填上你的模型 API Key，让 Agent
          直接在你的开发板上干活。
        </p>

        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="lg" asChild>
            <Link href="/register">
              免费注册
              <ArrowRight />
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link
              href="https://github.com/zglstudylinux/Embedded_Project_Agent"
              target="_blank"
              rel="noreferrer noopener"
            >
              <Github />
              查看源码
            </Link>
          </Button>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          无需信用卡 · 支持自定义模型服务商
        </p>
      </div>
    </section>
  );
}
