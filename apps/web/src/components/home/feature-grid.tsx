import Link from 'next/link';
import { ArrowUpRight, BookOpen, Bot, MessageSquareCode, Route, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface Feature {
  icon: LucideIcon;
  title: string;
  description: string;
  href: string;
  accent: string;
  bg: string;
  span: string;
  highlight?: boolean;
  tags?: readonly string[];
}

/**
 * 6 列栅格：第一行 Agent(3) + 学习路线(3)，第二行 项目(2) + 八股文(2) + 面试题(2)。
 * 正好铺满两行，无空洞。
 */
const FEATURES: readonly Feature[] = [
  {
    icon: Bot,
    title: '嵌入式项目 Agent',
    description:
      '读过你的原理图与芯片手册，能出方案、写驱动、逐步带学。支持工程模式与教学模式双模式切换。',
    href: '/agent',
    accent: 'text-primary',
    bg: 'bg-primary/10',
    span: 'sm:col-span-2 lg:col-span-3',
    highlight: true,
    tags: ['工程模式', '教学模式', '原理图解析', '知识库 RAG'],
  },
  {
    icon: Route,
    title: '嵌入式学习路线',
    description:
      '从 C 语言与数字电路起步，到 RTOS、Linux 驱动与系统构建，按阶段拆解知识点与验收标准。',
    href: '/roadmap',
    accent: 'text-copper',
    bg: 'bg-copper/10',
    span: 'sm:col-span-2 lg:col-span-3',
  },
  {
    icon: Wrench,
    title: '实战项目',
    description: '每个项目配套原理图、BOM、源码与调试记录，可复现、可量产参考。',
    href: '/projects',
    accent: 'text-copper',
    bg: 'bg-copper/10',
    span: 'lg:col-span-2',
  },
  {
    icon: BookOpen,
    title: '八股文',
    description: '按知识域组织的深度笔记：指针与内存、中断与并发、总线协议、启动流程。',
    href: '/articles',
    accent: 'text-signal',
    bg: 'bg-signal/10',
    span: 'lg:col-span-2',
  },
  {
    icon: MessageSquareCode,
    title: '面试题',
    description: '企业真题与高频考点，附答题思路与追问链，支持关键词检索。',
    href: '/interview',
    accent: 'text-primary',
    bg: 'bg-primary/10',
    span: 'sm:col-span-2 lg:col-span-2',
  },
] as const;

function isHighlighted(feature: Feature): feature is Feature & { highlight: true } {
  return feature.highlight === true;
}

export function FeatureGrid() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="max-w-2xl">
        <Badge variant="secondary" className="mb-4 font-mono text-[11px]">
          能力矩阵
        </Badge>
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          一条完整的学习与交付链路
        </h2>
        <p className="mt-3 text-muted-foreground">
          知识、项目、面试、AI 协作不再是四个割裂的工具。平台把资料沉淀成知识库，Agent
          直接在上面工作。
        </p>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          const highlighted = isHighlighted(feature);

          return (
            <Link
              key={feature.href}
              href={feature.href}
              className={cn(
                'group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card p-6 transition-all duration-300',
                'hover:border-primary/40 hover:bg-card/80',
                feature.span,
                highlighted && 'border-primary/30 bg-gradient-to-br from-card via-card to-accent/25',
              )}
            >
              {highlighted && (
                <div className="pointer-events-none absolute -right-16 -top-16 size-40 rounded-full bg-primary/20 blur-3xl" />
              )}

              <div className="relative flex items-start justify-between">
                <span
                  className={cn(
                    'flex size-11 items-center justify-center rounded-lg',
                    feature.bg,
                    feature.accent,
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <ArrowUpRight className="size-4 text-muted-foreground/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>

              <h3 className="relative mt-5 flex items-center gap-2 font-semibold">
                {feature.title}
                {highlighted && (
                  <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary">
                    new
                  </span>
                )}
              </h3>

              <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">
                {feature.description}
              </p>

              {feature.tags && (
                <div className="relative mt-4 flex flex-wrap gap-2">
                  {feature.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-border/80 bg-background/50 px-2 py-1 font-mono text-[10px] text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
