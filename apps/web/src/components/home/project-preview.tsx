import Link from 'next/link';
import { ArrowRight, Cpu, Radio, Usb, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

/** 首页项目精选（M0 用占位数据，M4 接 API） */
const PROJECTS = [
  {
    slug: 'esp32-weather-station',
    title: 'ESP32 桌面气象站',
    summary: 'ST7789 彩屏 + SHT30 + 网络校时，完整 UI 与低功耗策略。',
    board: 'ESP32-C3',
    tags: ['SPI', 'I2C', 'LVGL'],
    icon: Radio,
  },
  {
    slug: 'esp32-motor-foc',
    title: 'ESP32 无刷电机 FOC 驱动',
    summary: '基于 LEDC + ADC 的简易 FOC，含电流环与霍尔换相。',
    board: 'ESP32-S3',
    tags: ['PWM', 'ADC', '控制'],
    icon: Zap,
  },
  {
    slug: 'esp32-usb-device',
    title: 'ESP32-S3 USB 复合设备',
    summary: 'TinyUSB 实现 HID + CDC + MSC 三合一，免驱即插即用。',
    board: 'ESP32-S3',
    tags: ['USB', 'TinyUSB'],
    icon: Usb,
  },
] as const;

export function ProjectPreview() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="flex items-end justify-between gap-4">
        <div className="max-w-xl">
          <Badge variant="secondary" className="mb-4 font-mono text-[11px]">
            实战项目
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">配套开发板的可复现项目</h2>
          <p className="mt-3 text-muted-foreground">
            每个项目都基于自家板卡，原理图、BOM、源码、调试记录齐全。
          </p>
        </div>
        <Link
          href="/projects"
          className="hidden shrink-0 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-primary sm:flex"
        >
          全部项目
          <ArrowRight className="size-4" />
        </Link>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {PROJECTS.map((project) => {
          const Icon = project.icon;
          return (
            <Link
              key={project.slug}
              href={`/projects/${project.slug}`}
              className="group overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:border-primary/40"
            >
              {/* 封面占位：真实封面由 CoverService 生成 */}
              <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-gradient-to-br from-accent/40 via-card to-background">
                <div className="absolute inset-0 grid-bg opacity-40" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Icon className="size-12 text-primary/50 transition-transform duration-500 group-hover:scale-110" />
                </div>
                <span className="absolute left-3 top-3 rounded bg-background/80 px-2 py-1 font-mono text-[10px] text-muted-foreground backdrop-blur">
                  {project.board}
                </span>
              </div>
              <div className="p-5">
                <h3 className="font-semibold transition-colors group-hover:text-primary">
                  {project.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {project.summary}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {project.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-border/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
