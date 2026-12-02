import type { Metadata } from 'next';
import { Wrench } from 'lucide-react';
import { ContentShell, PlaceholderNote } from '@/components/content/content-shell';

export const metadata: Metadata = { title: '实战项目' };

export default function ProjectsPage() {
  return (
    <ContentShell
      eyebrow="实战项目"
      title="实战项目"
      description="基于自家开发板的可复现项目，配套原理图、BOM、源码与调试记录。每个项目都能用 Agent 深入追问细节。"
      icon={Wrench}
    >
      <PlaceholderNote
        title="内容即将上线"
        detail="项目展示由后台录入，包含封面、参数表（MCU/外设/接口）、项目截图、购买外链与源码包。详情页提供「用 Agent 深入此项目」入口。"
      />
    </ContentShell>
  );
}
