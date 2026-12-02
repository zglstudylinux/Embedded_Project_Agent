import type { Metadata } from 'next';
import { Database, FileUp, Shield, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ContentUploader } from '@/components/admin/content-uploader';
import { KnowledgeManager } from '@/components/admin/knowledge-manager';
import { ProjectManager } from '@/components/admin/project-manager';
import { AdminGuard } from '@/components/admin/admin-guard';

export const metadata: Metadata = {
  title: '管理后台',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <AdminGuard>
      <AdminContent />
    </AdminGuard>
  );
}

function AdminContent() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <Badge variant="outline" className="mb-4 gap-1.5">
        <Shield className="size-3.5 text-primary" />
        管理员
      </Badge>

      <h1 className="text-2xl font-semibold tracking-tight">管理后台</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        维护内容库、知识库与项目展示。内容用于前台浏览，知识库供 Agent 检索。
      </p>

      <section className="mt-10">
        <SectionHeader icon={FileUp} title="内容上传" />
        <p className="mb-4 text-sm text-muted-foreground">
          上传 Markdown 内容，系统会自动解析 frontmatter、生成封面并发布。
          重传同一 slug 会覆盖更新。
        </p>
        <ContentUploader />
      </section>

      <section className="mt-14">
        <SectionHeader icon={Database} title="知识库" />
        <p className="mb-4 text-sm text-muted-foreground">
          上传 Markdown 资料或项目源码（zip）。源码会按函数边界切块并注入
          文件路径与行号，向量化后供 Agent 混合检索（pgvector + 全文）。
        </p>
        <KnowledgeManager />
      </section>

      <section className="mt-14">
        <SectionHeader icon={Wrench} title="项目管理" />
        <ProjectManager />
      </section>

      <section className="mt-14 rounded-xl border border-border bg-card/40 p-6">
        <h2 className="text-sm font-medium">Frontmatter 规范</h2>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-background p-4 font-mono text-[11px] leading-relaxed text-muted-foreground">
{`---
title: ESP32 从点亮 LED 到 FreeRTOS 多任务
slug: esp32-from-blink-to-rtos
type: roadmap        # roadmap | article | interview
category: ESP32
tags: [ESP32, 入门, FreeRTOS]
summary: 一句话摘要
order: 10
cover: auto          # auto = 自动生成封面
source_url: https://...   # 可选，面试题原文
status: published    # draft | published
---`}
        </pre>
        <p className="mt-3 text-xs text-muted-foreground">
          完整说明见仓库 <code className="font-mono text-primary">docs/content-template.md</code>
        </p>
      </section>
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  title,
}: {
  icon: typeof FileUp;
  title: string;
}) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Icon className="size-4 text-primary" />
      <h2 className="font-medium">{title}</h2>
    </div>
  );
}
