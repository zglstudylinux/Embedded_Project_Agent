import type { Metadata } from 'next';
import { BookOpen } from 'lucide-react';
import { ContentShell } from '@/components/content/content-shell';
import { ContentBrowser } from '@/components/content/content-browser';
import { CONTENT_META } from '@/lib/content-meta';

export const metadata: Metadata = {
  title: '嵌入式八股文',
  description: '指针与内存、中断与并发、总线协议、启动流程 —— 按知识域组织的嵌入式深度笔记。',
};

export default function ArticlesPage() {
  const meta = CONTENT_META.article;

  return (
    <ContentShell
      eyebrow="八股文"
      title="嵌入式八股文"
      description={meta.description}
      icon={BookOpen}
    >
      <ContentBrowser
        type="article"
        basePath={meta.href}
        iconKey="article"
        tone="signal"
        emptyTitle={meta.emptyTitle}
        emptyDetail={meta.emptyDetail}
      />
    </ContentShell>
  );
}
