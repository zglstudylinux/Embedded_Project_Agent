import type { Metadata } from 'next';
import {
  ContentDetailPage,
  buildMetadata,
} from '@/components/content/content-detail-page';

export const generateMetadata = buildMetadata('interview');

export default function InterviewDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <ContentDetailPage type="interview" params={params} />;
}
