import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Bot, Cpu, Download, ExternalLink, ShoppingCart } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MarkdownView } from '@/components/content/markdown-view';

interface ProjectDetail {
  slug: string;
  title: string;
  summary: string;
  body: string | null;
  coverUrl: string | null;
  boardModel: string;
  mcu: string;
  tags: string[];
  specs: Record<string, string>;
  gallery: string[];
  externalUrl: string | null;
  sourceZipUrl: string | null;
  kbTags: string[];
}

async function fetchProject(slug: string): Promise<ProjectDetail | null> {
  const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:8000';

  try {
    const response = await fetch(`${apiOrigin}/api/showcase-projects/${slug}`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) return null;
    return (await response.json()) as ProjectDetail;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = await fetchProject(slug);
  if (!project) return { title: '项目不存在' };

  return {
    title: project.title,
    description: project.summary,
    openGraph: {
      title: project.title,
      description: project.summary,
      images: project.coverUrl ? [project.coverUrl] : undefined,
    },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await fetchProject(slug);
  if (!project) notFound();

  const specEntries = Object.entries(project.specs);

  return (
    <article>
      <div className="border-b border-border/60">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            返回项目列表
          </Link>

          <div className="mt-6 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="copper" className="font-mono text-[10px]">
                  {project.boardModel}
                </Badge>
                <Badge variant="outline" className="gap-1 font-mono text-[10px]">
                  <Cpu className="size-3" />
                  {project.mcu}
                </Badge>
              </div>

              <h1 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
                {project.title}
              </h1>
              <p className="mt-3 text-pretty text-muted-foreground">{project.summary}</p>

              <div className="mt-6 flex flex-wrap gap-2">
                {project.externalUrl && (
                  <Button asChild>
                    <a href={project.externalUrl} target="_blank" rel="noreferrer noopener">
                      <ShoppingCart />
                      了解 / 购买
                    </a>
                  </Button>
                )}
                <Button variant="outline" asChild>
                  <Link
                    href={`/agent?project=${encodeURIComponent(project.slug)}`}
                    className="gap-2"
                  >
                    <Bot />
                    用 Agent 深入此项目
                  </Link>
                </Button>
                {project.sourceZipUrl && (
                  <Button variant="ghost" asChild>
                    <a href={project.sourceZipUrl} target="_blank" rel="noreferrer noopener">
                      <Download />
                      下载源码
                    </a>
                  </Button>
                )}
              </div>

              {project.tags.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {project.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-border/80 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="relative aspect-[1200/630] overflow-hidden rounded-xl border border-border bg-gradient-to-br from-copper/20 via-card to-background">
              {project.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={project.coverUrl} alt={project.title} className="size-full object-cover" />
              ) : (
                <>
                  <div className="absolute inset-0 grid-bg opacity-30" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Cpu className="size-14 text-copper/40" />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
          <div className="min-w-0">
            {project.body ? (
              <MarkdownView markdown={project.body} />
            ) : (
              <p className="text-sm text-muted-foreground">项目文档待补充。</p>
            )}

            {project.gallery.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-4 border-b border-border pb-2 text-xl font-semibold">项目图片</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {project.gallery.map((src, index) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={`${src}-${index}`}
                      src={src}
                      alt={`${project.title} 图片 ${index + 1}`}
                      className="w-full rounded-lg border border-border"
                      loading="lazy"
                    />
                  ))}
                </div>
              </section>
            )}
          </div>

          {specEntries.length > 0 && (
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <h2 className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                规格参数
              </h2>
              <dl className="overflow-hidden rounded-lg border border-border">
                {specEntries.map(([key, value]) => (
                  <div
                    key={key}
                    className="flex justify-between gap-4 border-b border-border px-3 py-2.5 last:border-b-0"
                  >
                    <dt className="shrink-0 text-xs text-muted-foreground">{key}</dt>
                    <dd className="text-right text-xs font-medium">{value}</dd>
                  </div>
                ))}
              </dl>

              {project.kbTags.length > 0 && (
                <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-3">
                  <p className="text-xs font-medium text-primary">Agent 知识库范围</p>
                  <p className="mt-1 font-mono text-[10px] leading-relaxed text-muted-foreground">
                    {project.kbTags.join(' · ')}
                  </p>
                </div>
              )}

              {project.externalUrl && (
                <a
                  href={project.externalUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  查看产品页
                </a>
              )}
            </aside>
          )}
        </div>
      </div>
    </article>
  );
}
