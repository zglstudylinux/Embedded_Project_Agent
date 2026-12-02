/**
 * Markdown 解析与 frontmatter 校验。
 *
 * 只接受符合 docs/content-template.md 规范的 MD：
 * 上传时即校验，避免脏数据进入内容库。
 */
import matter from 'gray-matter';
import { marked } from 'marked';
import {
  contentFrontmatterSchema,
  type ContentFrontmatter,
  type ParsedMarkdown,
} from '@ep/contracts';

export class FrontmatterError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'FrontmatterError';
  }
}

/** 从 Markdown 正文提取标题，生成目录 */
function extractHeadings(markdown: string): ParsedMarkdown['headings'] {
  const headings: ParsedMarkdown['headings'] = [];
  const seen = new Map<string, number>();

  for (const line of markdown.split('\n')) {
    const match = /^(#{1,3})\s+(.+)$/.exec(line);
    if (!match?.[1] || !match[2]) continue;

    const level = match[1].length;
    const text = match[2].trim();
    // GitHub 风格锚点：小写、空格转连字符、去特殊符号
    const base = text
      .toLowerCase()
      .replace(/[^\w\u4e00-\u9fa5\s-]/g, '')
      .replace(/\s+/g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);

    headings.push({
      level,
      text,
      id: count === 0 ? base : `${base}-${count}`,
    });
  }

  return headings;
}

/** 解析并校验单个 MD 文件 */
export function parseMarkdown(raw: string, fileName?: string): ParsedMarkdown {
  const parsed = matter(raw);

  const result = contentFrontmatterSchema.safeParse(parsed.data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path.join('.');
    throw new FrontmatterError(
      `${fileName ? `[${fileName}] ` : ''}frontmatter 校验失败${field ? `（字段 ${field}）` : ''}：${issue?.message ?? '未知错误'}`,
      field,
    );
  }

  const body = parsed.content.trim();
  if (!body) {
    throw new FrontmatterError(
      `${fileName ? `[${fileName}] ` : ''}正文为空`,
      'body',
    );
  }

  return {
    frontmatter: result.data,
    body,
    headings: extractHeadings(body),
  };
}

/** Markdown → HTML（服务端渲染用；前端另有 react-markdown 路径） */
export async function markdownToHtml(markdown: string): Promise<string> {
  return marked.parse(markdown, { async: true });
}

export type { ContentFrontmatter };
