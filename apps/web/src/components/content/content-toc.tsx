'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

export interface TocHeading {
  level: number;
  text: string;
  id: string;
}

/** 文章目录：滚动时高亮当前章节 */
export function ContentToc({ headings }: { headings: TocHeading[] }) {
  const [activeId, setActiveId] = useState<string>('');

  useEffect(() => {
    const elements = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: 0 },
    );

    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [headings]);

  return (
    <nav className="sticky top-24 text-sm">
      <p className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        目录
      </p>
      <ul className="space-y-2 border-l border-border">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className={cn(
                '-ml-px block border-l py-0.5 leading-snug transition-colors',
                heading.level === 3 ? 'pl-6 text-[13px]' : 'pl-4',
                activeId === heading.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
