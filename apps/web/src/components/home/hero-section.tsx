import Link from 'next/link';
import { ArrowRight, CircuitBoard, Cpu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const STATS = [
  { value: '1,200+', label: '企业面试真题' },
  { value: '40+', label: '实战项目案例' },
  { value: '200+', label: '芯片手册与原理图' },
  { value: '6', label: '板卡知识库' },
];

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-border/40">
      {/* 背景层：网格 + 光晕 + 芯片纹理 */}
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-[0.35]" />
      <div className="pointer-events-none absolute -left-40 top-0 size-[520px] rounded-full bg-primary/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 size-[420px] rounded-full bg-signal/10 blur-[120px]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-background to-transparent" />

      <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8 lg:py-32">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="outline" className="mx-auto mb-6 gap-1.5 py-1 pl-2 pr-3">
            <Cpu className="size-3.5 text-primary" />
            <span className="font-mono text-[11px] tracking-wide">
              ESP32 · T113 · RK3588 · STM32
            </span>
          </Badge>

          <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
            <span className="text-gradient">从看懂硬件到写出固件</span>
            <br />
            <span className="text-foreground/90">一个平台走完嵌入式成长路径</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            系统化学习路线、可上手复现的实战项目、覆盖高频考点的八股文与面试题，
            以及一个真正熟悉你家开发板每一颗芯片和每一根 GPIO 的 AI Agent。
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/agent">
                开始使用 Agent
                <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/roadmap">
                <CircuitBoard />
                浏览学习路线
              </Link>
            </Button>
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            手机号注册即用 · 支持 DeepSeek / GLM / Moonshot 等模型
          </p>
        </div>

        <dl className="mx-auto mt-16 grid max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/60 bg-border/60 sm:grid-cols-4">
          {STATS.map((stat) => (
            <div key={stat.label} className="bg-card/80 px-4 py-6 text-center backdrop-blur">
              <dt className="sr-only">{stat.label}</dt>
              <dd>
                <div className="font-mono text-2xl font-semibold tracking-tight text-foreground">
                  {stat.value}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{stat.label}</div>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
