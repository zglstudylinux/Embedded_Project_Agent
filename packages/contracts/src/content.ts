/**
 * 内容中心与项目展示的类型契约。
 */
import { z } from 'zod';

/** 内容类型：学习路线 / 八股文 / 面试题 */
export const contentTypeSchema = z.enum(['roadmap', 'article', 'interview']);
export type ContentType = z.infer<typeof contentTypeSchema>;

export const contentStatusSchema = z.enum(['draft', 'published', 'archived']);
export type ContentStatus = z.infer<typeof contentStatusSchema>;

/** MD frontmatter 规范（docs/content-template.md 与之对应） */
export const contentFrontmatterSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug 必须为小写 kebab-case'),
  type: contentTypeSchema,
  category: z.string().max(50).optional(),
  tags: z.array(z.string().max(30)).max(20).default([]),
  summary: z.string().max(500).optional(),
  order: z.number().int().default(0),
  /** auto = 自动生成封面；也可填自定义图片 URL */
  cover: z.string().default('auto'),
  /** 面试题原文链接 */
  source_url: z.string().url().optional(),
  status: contentStatusSchema.default('published'),
});
export type ContentFrontmatter = z.infer<typeof contentFrontmatterSchema>;

/** 上传 MD 的解析结果 */
export interface ParsedMarkdown {
  frontmatter: ContentFrontmatter;
  /** 正文（已去除 frontmatter） */
  body: string;
  /** 正文提取的一级/二级标题，用于目录 */
  headings: Array<{ level: number; text: string; id: string }>;
}

/** 项目展示 */
export const showcaseProjectSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  coverUrl: z.string(),
  boardModel: z.string(),
  mcu: z.string(),
  tags: z.array(z.string()),
  /** 参数字段：外设 / 接口 / 供电 等 */
  specs: z.record(z.string(), z.string()).default({}),
  gallery: z.array(z.string()).default([]),
  /** 购买 / 详情外链 */
  externalUrl: z.string().url().nullable().default(null),
  /** 源码包下载地址 */
  sourceZipUrl: z.string().url().nullable().default(null),
  order: z.number().int().default(0),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
});
export type ShowcaseProject = z.infer<typeof showcaseProjectSchema>;

/** 知识库文档状态 */
export const documentStatusSchema = z.enum([
  'pending',
  'uploading',
  'parsing',
  'ready',
  'failed',
]);
export type DocumentStatus = z.infer<typeof documentStatusSchema>;

/** 知识库分区 */
export const knowledgeBaseSlugSchema = z.enum([
  'kb-official-hardware',
  'kb-official-projects',
  'kb-user-uploads',
]);
export type KnowledgeBaseSlug = z.infer<typeof knowledgeBaseSlugSchema>;
