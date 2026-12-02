import type { Metadata } from 'next';
import { Route } from 'lucide-react';
import { ContentShell } from '@/components/content/content-shell';
import { ContentBrowser } from '@/components/content/content-browser';
import { CONTENT_META } from '@/lib/content-meta';

export const metadata: Metadata = {
  title: '嵌入式学习路线',
  description: '按阶段拆解的嵌入式学习路径，含知识点与验收标准，覆盖 ESP32 / STM32 / Linux。',
};

export default function RoadmapPage() {
  const meta = CONTENT_META.roadmap;

  return (
    <ContentShell
      eyebrow="学习路线"
      title="嵌入式学习路线"
      description={meta.description}
      icon={Route}
    >
      <ContentBrowser
        type="roadmap"
        basePath={meta.href}
        iconKey="roadmap"
        tone="copper"
        emptyTitle={meta.emptyTitle}
        emptyDetail={meta.emptyDetail}
      />
    </ContentShell>
  );
}
