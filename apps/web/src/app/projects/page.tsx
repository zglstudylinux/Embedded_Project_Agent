'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Cpu, Loader2, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface Project {
  slug: string;
  title: string;
  summary: string;
  coverUrl: string | null;
  boardModel: string;
  mcu: string;
  tags: string[];
  featured: boolean;
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMcu, setActiveMcu] = useState<string | null>(null);
  const [mcus, setMcus] = useState<string[]>([]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const query = activeMcu ? `?mcu=${encodeURIComponent(activeMcu)}` : '';
        const response = await fetch(`/api/showcase-projects${query}`);
        if (!response.ok) throw new Error('加载失败');
        const data = (await response.json()) as Project[];
        setProjects(data);

        // 首次加载时收集全部 MCU 作为筛选选项
        if (!activeMcu && data.length > 0) {
          setMcus([...new Set(data.map((p) => p.mcu))]);
        }
      } catch {
        setProjects([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [activeMcu]);

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-[0.15]" />
      <div className="pointer-events-none absolute -right-32 top-0 size-[420px] rounded-full bg-copper/5 blur-[120px]" />

      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <Badge variant="outline" className="mb-4 gap-1.5">
          <Wrench className="size-3.5 text-copper" />
          实战项目
        </Badge>
        <h1 className="max-w-2xl text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          实战项目
        </h1>
        <p className="mt-3 max-w-2xl text-pretty text-muted-foreground">
          基于自家开发板的可复现项目，配套原理图、BOM、源码与调试记录。
          每个项目都能用 Agent 深入追问细节。
        </p>

        {mcus.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveMcu(null)}
              className={cn(
                'rounded-md border px-3 py-1.5 text-xs transition-colors',
                activeMcu === null
                  ? 'border-copper/40 bg-copper/10 text-copper'
                  : 'border-border text-muted-foreground hover:border-copper/30 hover:text-foreground',
              )}
            >
              全部
            </button>
            {mcus.map((mcu) => (
              <button
                key={mcu}
                type="button"
                onClick={() => setActiveMcu(mcu)}
                className={cn(
                  'rounded-md border px-3 py-1.5 text-xs transition-colors',
                  activeMcu === mcu
                    ? 'border-copper/40 bg-copper/10 text-copper'
                    : 'border-border text-muted-foreground hover:border-copper/30 hover:text-foreground',
                )}
              >
                {mcu}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="mt-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            加载中…
          </div>
        ) : projects.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
            <Cpu className="mx-auto size-8 text-muted-foreground/50" />
            <p className="mt-3 font-medium text-foreground/80">还没有发布的项目</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              项目由后台录入，包含封面、参数表（MCU/外设/接口）、项目截图、购买外链与源码包。
              详情页提供「用 Agent 深入此项目」入口。
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <Link
                key={project.slug}
                href={`/projects/${project.slug}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:border-copper/40"
              >
                <div className="relative aspect-[1200/630] overflow-hidden border-b border-border bg-gradient-to-br from-copper/20 via-card to-background">
                  {project.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={project.coverUrl}
                      alt={project.title}
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  ) : (
                    <>
                      <div className="absolute inset-0 grid-bg opacity-30" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Cpu className="size-10 text-copper/40" />
                      </div>
                    </>
                  )}
                  <span className="absolute left-3 top-3 rounded bg-background/85 px-2 py-1 font-mono text-[10px] text-foreground/80 backdrop-blur">
                    {project.boardModel}
                  </span>
                  {project.featured && (
                    <span className="absolute right-3 top-3 rounded bg-copper/90 px-2 py-1 font-mono text-[10px] font-medium text-background">
                      精选
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-semibold transition-colors group-hover:text-copper">
                    {project.title}
                  </h2>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                    {project.summary}
                  </p>

                  <div className="mt-auto flex items-center justify-between pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {project.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-border/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-copper" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
