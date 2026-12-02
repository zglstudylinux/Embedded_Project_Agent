import Link from 'next/link';
import { ArrowUpRight, BookOpen, MessageSquareCode, Route } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ContentListItem {
  slug: string;
  title: string;
  summary: string | null;
  category: string | null;
  tags: string[];
  coverUrl: string | null;
  viewCount: number;
  publishedAt: string | null;
}

/** 内容类型 → 图标（客户端组件不能接收函数/组件作为 prop，改用字符串键映射） */
const ICONS = {
  roadmap: Route,
  article: BookOpen,
  interview: MessageSquareCode,
} as const;

export type ContentIconKey = keyof typeof ICONS;

interface ContentGridProps {
  items: ContentListItem[];
  basePath: string;
  iconKey: ContentIconKey;
  /** 无封面时的渐变装饰色 */
  tone?: 'primary' | 'copper' | 'signal';
}

const TONE_CLASS = {
  primary: 'from-primary/25 via-card to-background text-primary',
  copper: 'from-copper/25 via-card to-background text-copper',
  signal: 'from-signal/25 via-card to-background text-signal',
} as const;

export function ContentGrid({ items, basePath, iconKey, tone = 'primary' }: ContentGridProps) {
  const Icon = ICONS[iconKey];
  return (
    <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <Link
          key={item.slug}
          href={`${basePath}/${item.slug}`}
          className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:border-primary/40"
        >
          <div
            className={cn(
              'relative aspect-[1200/630] overflow-hidden border-b border-border bg-gradient-to-br',
              TONE_CLASS[tone],
            )}
          >
            {item.coverUrl ? (
              // 封面由后端生成，静态资源直出
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.coverUrl}
                alt={item.title}
                className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                loading="lazy"
              />
            ) : (
              <>
                <div className="absolute inset-0 grid-bg opacity-30" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Icon className="size-10 opacity-40" />
                </div>
              </>
            )}

            {item.category && (
              <span className="absolute left-3 top-3 rounded bg-background/85 px-2 py-1 font-mono text-[10px] text-foreground/80 backdrop-blur">
                {item.category}
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col p-5">
            <h3 className="font-semibold leading-snug transition-colors group-hover:text-primary">
              {item.title}
            </h3>
            {item.summary && (
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                {item.summary}
              </p>
            )}

            <div className="mt-auto flex items-center justify-between pt-4">
              <div className="flex flex-wrap gap-1.5">
                {item.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-border/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
