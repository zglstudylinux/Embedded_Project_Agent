import type { ContentType } from '@ep/contracts';

/** 各内容模块的展示元数据 */
export const CONTENT_META: Record<
  ContentType,
  {
    label: string;
    href: string;
    description: string;
    emptyTitle: string;
    emptyDetail: string;
  }
> = {
  roadmap: {
    label: '学习路线',
    href: '/roadmap',
    description:
      '按阶段拆解的学习路径，每一步都有明确的知识点与验收标准。从 C 语言与数字电路起步，逐步走到 RTOS、Linux 驱动与系统构建。',
    emptyTitle: '还没有发布的学习路线',
    emptyDetail:
      '管理员在后台上传 .md 文件后，这里会自动渲染阶段卡片与时间轴，并生成封面。',
  },
  article: {
    label: '八股文',
    href: '/articles',
    description:
      '按知识域组织的深度笔记：指针与内存、中断与并发、总线协议、启动流程。支持代码高亮与 Mermaid 图。',
    emptyTitle: '还没有发布的八股文',
    emptyDetail: '管理员后台上传 .md 后，会按 category 自动归类，并生成封面。',
  },
  interview: {
    label: '面试题',
    href: '/interview',
    description:
      '企业真题与高频考点，附答题思路与追问链，支持关键词检索。每道题可关联原文出处。',
    emptyTitle: '还没有发布的面试题',
    emptyDetail: '管理员后台上传 .md 后即可浏览与搜索，支持关联原文链接。',
  },
};
