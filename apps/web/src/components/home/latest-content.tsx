import Link from 'next/link';
import { ArrowRight, BookOpen, Bot, Route } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const LATEST = [
  {
    type: 'roadmap',
    icon: Route,
    label: '学习路线',
    title: 'ESP32 从点亮 LED 到 FreeRTOS 多任务',
    meta: '12 个阶段 · 含验收标准',
    href: '/roadmap/esp32-from-blink-to-rtos',
  },
  {
    type: 'article',
    icon: BookOpen,
    label: '八股文',
    title: '中断上下半部：为什么 ISR 里不能睡眠',
    meta: '操作系统 · 约 8 分钟',
    href: '/articles/interrupt-top-bottom-half',
  },
  {
    type: 'interview',
    icon: Bot,
    label: '面试题',
    title: 'volatile 到底解决什么问题？',
    meta: 'C 语言 · 高频真题',
    href: '/interview/volatile-keyword',
  },
] as const;

export function LatestContent() {
  return (
    <section className="border-t border-border/40 bg-card/20">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="max-w-xl">
          <Badge variant="secondary" className="mb-4 font-mono text-[11px]">
            最新更新
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">持续沉淀的内容库</h2>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {LATEST.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col justify-between rounded-xl border border-border bg-card p-6 transition-all duration-300 hover:border-primary/40"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Icon className="size-4 text-primary" />
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      {item.label}
                    </span>
                  </div>
                  <h3 className="mt-4 font-semibold leading-snug transition-colors group-hover:text-primary">
                    {item.title}
                  </h3>
                </div>
                <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{item.meta}</span>
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
