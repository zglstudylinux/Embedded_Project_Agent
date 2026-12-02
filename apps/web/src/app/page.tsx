import { AgentShowcase } from '@/components/home/agent-showcase';
import { CtaSection } from '@/components/home/cta-section';
import { FeatureGrid } from '@/components/home/feature-grid';
import { HeroSection } from '@/components/home/hero-section';
import { LatestContent } from '@/components/home/latest-content';
import { ProjectPreview } from '@/components/home/project-preview';

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <FeatureGrid />
      <AgentShowcase />
      <ProjectPreview />
      <LatestContent />
      <CtaSection />
    </>
  );
}
