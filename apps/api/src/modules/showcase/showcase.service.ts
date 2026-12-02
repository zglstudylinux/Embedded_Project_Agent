import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ShowcaseService {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: { mcu?: string; tag?: string }) {
    return this.prisma.showcaseProject.findMany({
      where: {
        status: 'published',
        ...(params.mcu ? { mcu: params.mcu } : {}),
        ...(params.tag ? { tags: { has: params.tag } } : {}),
      },
      select: {
        slug: true,
        title: true,
        summary: true,
        coverUrl: true,
        boardModel: true,
        mcu: true,
        tags: true,
        featured: true,
      },
      orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }],
    });
  }

  async detail(slug: string) {
    const project = await this.prisma.showcaseProject.findUnique({ where: { slug } });
    if (!project || project.status !== 'published') {
      throw new NotFoundException('项目不存在');
    }
    return project;
  }

  /**
   * 生成 Agent 注入上下文：项目 + 板卡 + 关联知识库标签。
   * 前端「用 Agent 深入此项目」按钮调用。
   */
  async buildAgentContext(slug: string) {
    const project = await this.detail(slug);

    return {
      projectSlug: project.slug,
      title: project.title,
      boardModel: project.boardModel,
      mcu: project.mcu,
      kbTags: project.kbTags,
      systemContext: [
        `当前项目：${project.title}（${project.boardModel} / ${project.mcu}）`,
        `项目摘要：${project.summary}`,
        project.kbTags.length
          ? `检索范围限定知识库标签：${project.kbTags.join('、')}`
          : '检索范围为官方开发板资料',
      ].join('\n'),
    };
  }
}
