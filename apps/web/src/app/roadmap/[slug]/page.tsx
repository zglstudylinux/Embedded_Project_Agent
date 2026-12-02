import type { Metadata } from 'next';
import {
  ContentDetailPage,
  buildMetadata,
} from '@/components/content/content-detail-page';

export const generateMetadata = buildMetadata('roadmap');

export default function RoadmapDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <ContentDetailPage type="roadmap" params={params} />;
}
