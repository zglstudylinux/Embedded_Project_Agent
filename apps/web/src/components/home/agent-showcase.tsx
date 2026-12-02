import Link from 'next/link';
import { Bot, Check, GraduationCap, Terminal, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ENG_STEPS = [
  { label: '澄清需求', detail: '确认板卡型号、外设、性能约束' },
  { label: '方案设计', detail: '选型、引脚分配、模块划分' },
  { label: '任务拆解', detail: '生成可勾选的任务清单' },
  { label: '逐文件生成', detail: '按工程结构产出可编译代码' },
  { label: '导出工程', detail: '接线表、BOM、README 一并打包' },
];

const TEACH_STEPS = [
  { label: '目标拆解', detail: '把需求拆成可掌握的知识点' },
  { label: '分步引导', detail: '先讲思路，再让你自己动手' },
  { label: '检查点', detail: '复述与小测，确认真的理解' },
  { label: '对照实现', detail: '你先写，再对照参考代码' },
  { label: '底层追问', detail: '寄存器、时序、算法逐层深入' },
];

function ModeColumn({
  icon: Icon,
  title,
  subtitle,
  steps,
  tone,
}: {
  icon: typeof Bot;
  title: string;
  subtitle: string;
  steps: typeof ENG_STEPS;
  tone: 'primary' | 'signal';
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'flex size-10 items-center justify-center rounded-lg',
            tone === 'primary' ? 'bg-primary/10 text-primary' : 'bg-signal/10 text-signal',
          )}
        >
          <Icon className="size-5" />
        </span>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>

      <ol className="mt-6 space-y-4">
        {steps.map((step, index) => (
          <li key={step.label} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px]',
                  tone === 'primary'
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-signal/40 bg-signal/10 text-signal',
                )}
              >
                {index + 1}
              </span>
              {index < steps.length - 1 && <span className="mt-1 w-px flex-1 bg-border" />}
            </div>
            <div className="pb-1">
              <p className="text-sm font-medium leading-6">{step.label}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function AgentShowcase() {
  return (
    <section className="relative overflow-hidden border-y border-border/40 bg-card/20">
      <div className="pointer-events-none absolute left-1/2 top-0 size-[600px] -translate-x-1/2 rounded-full bg-primary/5 blur-[120px]" />

      <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <Badge variant="outline" className="mb-4 gap-1.5">
              <Bot className="size-3.5 text-primary" />
              嵌入式项目 Agent
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              它读过你的原理图，所以能直接给答案
            </h2>
            <p className="mt-3 text-muted-foreground">
              平台把开发板原理图、芯片手册、项目源码全部灌进知识库。Agent
              回答引脚定义、电气参数、驱动实现时都能给出可回溯的来源。
            </p>
          </div>
          <Button variant="outline" asChild className="shrink-0">
            <Link href="/agent">
              进入工作台
              <Terminal />
            </Link>
          </Button>
        </div>

        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <ModeColumn
            icon={Wrench}
            title="工程模式"
            subtitle="给需求，交付可运行工程"
            steps={ENG_STEPS}
            tone="primary"
          />
          <ModeColumn
            icon={GraduationCap}
            title="教学模式"
            subtitle="带你从底层原理走到实现"
            steps={TEACH_STEPS}
            tone="signal"
          />
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            '引用到 PDF 页码与源码行号',
            '支持 DeepSeek / GLM / Moonshot',
            '产物可一键导出 zip 工程',
          ].map((item) => (
            <div
              key={item}
              className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-background/40 px-4 py-3 text-sm text-muted-foreground"
            >
              <Check className="size-4 shrink-0 text-primary" />
              {item}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
