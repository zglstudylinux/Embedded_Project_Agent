import type { Metadata } from 'next';
import { MessageSquareCode } from 'lucide-react';
import { ContentShell } from '@/components/content/content-shell';
import { ContentBrowser } from '@/components/content/content-browser';
import { CONTENT_META } from '@/lib/content-meta';

export const metadata: Metadata = {
  title: '嵌入式面试题',
  description: '嵌入式企业真题与高频考点，含答题思路与追问链，支持关键词检索。',
};

export default function InterviewPage() {
  const meta = CONTENT_META.interview;

  return (
    <ContentShell
      eyebrow="面试题"
      title="嵌入式面试题"
      description={meta.description}
      icon={MessageSquareCode}
    >
      <ContentBrowser
        type="interview"
        basePath={meta.href}
        iconKey="interview"
        tone="primary"
        emptyTitle={meta.emptyTitle}
        emptyDetail={meta.emptyDetail}
      />
    </ContentShell>
  );
}
