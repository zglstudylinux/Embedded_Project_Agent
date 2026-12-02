import Link from 'next/link';
import { ArrowRight, Cpu } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface Project {
  slug: string;
  title: string;
  summary: string;
  coverUrl: string | null;
  boardModel: string;
  mcu: string;
  tags: string[];
}

async function fetchFeatured(): Promise<Project[]> {
  const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:8000';

  try {
    const response = await fetch(`${apiOrigin}/api/showcase-projects`, {
      next: { revalidate: 120 },
    });
    if (!response.ok) return [];
    const projects = (await response.json()) as Project[];
    return projects.slice(0, 3);
  } catch {
    return [];
  }
}

export async function ProjectPreview() {
  const projects = await fetchFeatured();

  // 无数据时不渲染整段，保持首页优雅降级
  if (projects.length === 0) return null;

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
          className="hidden shrink-0 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-copper sm:flex"
        >
          全部项目
          <ArrowRight className="size-4" />
        </Link>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {projects.map((project) => (
          <Link
            key={project.slug}
            href={`/projects/${project.slug}`}
            className="group overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:border-copper/40"
          >
            <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-gradient-to-br from-copper/20 via-card to-background">
              {project.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={project.coverUrl}
                  alt={project.title}
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                />
              ) : (
                <>
                  <div className="absolute inset-0 grid-bg opacity-40" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Cpu className="size-12 text-copper/50 transition-transform duration-500 group-hover:scale-110" />
                  </div>
                </>
              )}
              <span className="absolute left-3 top-3 rounded bg-background/80 px-2 py-1 font-mono text-[10px] text-muted-foreground backdrop-blur">
                {project.boardModel}
              </span>
            </div>

            <div className="p-5">
              <h3 className="font-semibold transition-colors group-hover:text-copper">
                {project.title}
              </h3>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                {project.summary}
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {project.tags.slice(0, 3).map((tag) => (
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
        ))}
      </div>
    </section>
  );
}
