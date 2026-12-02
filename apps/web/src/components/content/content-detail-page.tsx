import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Calendar, ExternalLink, Eye } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { MarkdownView, extractHeadings } from '@/components/content/markdown-view';
import { ContentToc } from '@/components/content/content-toc';
import { CONTENT_META } from '@/lib/content-meta';

export interface ContentDetail {
  slug: string;
  title: string;
  summary: string | null;
  category: string | null;
  tags: string[];
  body: string;
  coverUrl: string | null;
  sourceUrl: string | null;
  viewCount: number;
  publishedAt: string | null;
}

export async function fetchContent(type: string, slug: string): Promise<ContentDetail | null> {
  const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:8000';

  try {
    const response = await fetch(`${apiOrigin}/api/content/${type}/${slug}`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) return null;
    return (await response.json()) as ContentDetail;
  } catch {
    return null;
  }
}

/** 三个内容模块共用的详情页布局 */
export async function ContentDetailPage({
  type,
  params,
}: {
  type: 'roadmap' | 'article' | 'interview';
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await fetchContent(type, slug);
  if (!item) notFound();

  const meta = CONTENT_META[type];
  const headings = extractHeadings(item.body);

  return (
    <article className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-primary/5 to-transparent" />

      <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <Link
          href={meta.href}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          返回{meta.label}
        </Link>

        <header className="mt-6 border-b border-border pb-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default" className="font-mono text-[10px]">
              {meta.label}
            </Badge>
            {item.category && <Badge variant="outline">{item.category}</Badge>}
          </div>

          <h1 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            {item.title}
          </h1>

          {item.summary && (
            <p className="mt-3 max-w-3xl text-pretty text-muted-foreground">{item.summary}</p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            {item.publishedAt && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-3.5" />
                {new Date(item.publishedAt).toLocaleDateString('zh-CN')}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Eye className="size-3.5" />
              {item.viewCount} 次阅读
            </span>
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                <ExternalLink className="size-3.5" />
                查看原文
              </a>
            )}
          </div>

          {item.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-border/80 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </header>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_220px]">
          <div className="min-w-0">
            <MarkdownView markdown={item.body} />
          </div>

          {headings.length > 2 && (
            <aside className="hidden lg:block">
              <ContentToc headings={headings} />
            </aside>
          )}
        </div>
      </div>
    </article>
  );
}

export function buildMetadata(
  type: 'roadmap' | 'article' | 'interview',
): (props: { params: Promise<{ slug: string }> }) => Promise<Metadata> {
  return async ({ params }) => {
    const { slug } = await params;
    const item = await fetchContent(type, slug);

    if (!item) return { title: '内容不存在' };

    return {
      title: item.title,
      description: item.summary ?? undefined,
      openGraph: {
        title: item.title,
        description: item.summary ?? undefined,
        images: item.coverUrl ? [item.coverUrl] : undefined,
      },
    };
  };
}
