'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import type { ContentType } from '@ep/contracts';
import {
  ContentGrid,
  type ContentIconKey,
  type ContentListItem,
} from './content-grid';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ContentBrowserProps {
  type: ContentType;
  basePath: string;
  iconKey: ContentIconKey;
  tone?: 'primary' | 'copper' | 'signal';
  emptyTitle: string;
  emptyDetail: string;
}

interface ListResponse {
  items: ContentListItem[];
  total: number;
  page: number;
  pageSize: number;
}

interface CategoryCount {
  category: string;
  count: number;
}

export function ContentBrowser({
  type,
  basePath,
  iconKey,
  tone,
  emptyTitle,
  emptyDetail,
}: ContentBrowserProps) {
  const [items, setItems] = useState<ContentListItem[]>([]);
  const [categories, setCategories] = useState<CategoryCount[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pageSize = 12;

  const load = useCallback(
    async (params: { q: string; category: string | null; page: number }) => {
      setLoading(true);
      setError(null);

      const search = new URLSearchParams({ page: String(params.page), pageSize: String(pageSize) });
      if (params.q) search.set('q', params.q);
      if (params.category) search.set('category', params.category);

      try {
        const response = await fetch(`/api/content/${type}?${search.toString()}`);
        if (!response.ok) throw new Error('加载失败');
        const data = (await response.json()) as ListResponse;
        setItems(data.items);
        setTotal(data.total);
      } catch {
        setError('加载失败，请稍后重试');
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    [type],
  );

  // 分类只在无搜索词时加载一次
  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch(`/api/content/${type}/categories`);
        if (response.ok) setCategories((await response.json()) as CategoryCount[]);
      } catch {
        // 分类加载失败不影响主列表
      }
    })();
  }, [type]);

  useEffect(() => {
    void load({ q: activeQuery, category: activeCategory, page });
  }, [load, activeQuery, activeCategory, page]);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setActiveQuery(query.trim());
  }

  function pickCategory(category: string | null) {
    setPage(1);
    setActiveCategory(category);
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      {/* 搜索与分类 */}
      <div className="mt-8 flex flex-col gap-4">
        <form onSubmit={submitSearch} className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索标题、摘要或正文关键词…"
            className="h-10 w-full rounded-md border border-input bg-background pl-10 pr-20 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
          />
          <Button
            type="submit"
            size="sm"
            variant="ghost"
            className="absolute right-1.5 top-1.5"
            disabled={loading}
          >
            搜索
          </Button>
        </form>

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => pickCategory(null)}
              className={cn(
                'rounded-md border px-3 py-1.5 text-xs transition-colors',
                activeCategory === null
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:border-primary/30 hover:text-foreground',
              )}
            >
              全部
            </button>
            {categories.map((item) => (
              <button
                key={item.category}
                type="button"
                onClick={() => pickCategory(item.category)}
                className={cn(
                  'rounded-md border px-3 py-1.5 text-xs transition-colors',
                  activeCategory === item.category
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:border-primary/30 hover:text-foreground',
                )}
              >
                {item.category}
                <span className="ml-1.5 font-mono text-[10px] opacity-60">{item.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 结果统计 */}
      {(activeQuery || activeCategory) && !loading && (
        <p className="mt-4 text-xs text-muted-foreground">
          找到 <span className="font-mono text-foreground">{total}</span> 条结果
          {activeQuery && ` · 关键词「${activeQuery}」`}
          {activeCategory && ` · 分类「${activeCategory}」`}
        </p>
      )}

      {/* 内容区 */}
      {loading ? (
        <div className="mt-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          加载中…
        </div>
      ) : error ? (
        <div className="mt-16 rounded-xl border border-destructive/30 bg-destructive/10 p-8 text-center text-sm text-destructive">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
          <p className="font-medium text-foreground/80">
            {activeQuery || activeCategory ? '没有匹配的内容' : emptyTitle}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            {activeQuery || activeCategory
              ? '试试换个关键词，或清除筛选条件。'
              : emptyDetail}
          </p>
          {(activeQuery || activeCategory) && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setQuery('');
                setActiveQuery('');
                setActiveCategory(null);
                setPage(1);
              }}
            >
              清除筛选
            </Button>
          )}
        </div>
      ) : (
        <>
          <ContentGrid items={items} basePath={basePath} iconKey={iconKey} tone={tone} />

          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                上一页
              </Button>
              <span className="px-3 font-mono text-xs text-muted-foreground">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                下一页
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
