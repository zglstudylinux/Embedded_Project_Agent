import Link from 'next/link';
import { ArrowRight, BookOpen, MessageSquareCode, Route } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { CONTENT_META } from '@/lib/content-meta';

interface ContentItem {
  slug: string;
  title: string;
  summary: string | null;
  category: string | null;
}

interface Section {
  type: 'roadmap' | 'article' | 'interview';
  items: ContentItem[];
}

const ICONS = {
  roadmap: Route,
  article: BookOpen,
  interview: MessageSquareCode,
} as const;

async function fetchLatest(
  type: 'roadmap' | 'article' | 'interview',
): Promise<ContentItem[]> {
  const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:8000';

  try {
    const response = await fetch(
      `${apiOrigin}/api/content/${type}?page=1&pageSize=1`,
      { next: { revalidate: 120 } },
    );
    if (!response.ok) return [];
    const data = (await response.json()) as { items?: ContentItem[] };
    return data.items ?? [];
  } catch {
    return [];
  }
}

export async function LatestContent() {
  const [roadmap, article, interview] = await Promise.all([
    fetchLatest('roadmap'),
    fetchLatest('article'),
    fetchLatest('interview'),
  ]);

  const sections: Section[] = (
    [
      { type: 'roadmap', items: roadmap },
      { type: 'article', items: article },
      { type: 'interview', items: interview },
    ] as const
  ).filter((section) => section.items.length > 0);

  if (sections.length === 0) return null;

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
          {sections.map(({ type, items }) => {
            const Icon = ICONS[type];
            const meta = CONTENT_META[type];
            const item = items[0];
            if (!item) return null;

            return (
              <Link
                key={type}
                href={`${meta.href}/${item.slug}`}
                className="group flex flex-col justify-between rounded-xl border border-border bg-card p-6 transition-all duration-300 hover:border-primary/40"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Icon className="size-4 text-primary" />
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      {meta.label}
                    </span>
                    {item.category && (
                      <span className="ml-auto rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {item.category}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-4 font-semibold leading-snug transition-colors group-hover:text-primary">
                    {item.title}
                  </h3>
                  {item.summary && (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {item.summary}
                    </p>
                  )}
                </div>
                <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
                  <span>查看详情</span>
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
