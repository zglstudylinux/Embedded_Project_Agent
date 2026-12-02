/**
 * 极简 Markdown 渲染器。
 *
 * 不引入 react-markdown（体积大且需要额外插件），
 * 手写一个覆盖平台实际用到的语法子集：
 * 标题、段落、代码块、行内代码、列表、表格、引用、粗体、链接。
 *
 * 安全性：所有文本走 React 转义（不用 dangerouslySetInnerHTML）。
 */
import { cn } from '@/lib/utils';

interface Heading {
  level: number;
  text: string;
  id: string;
}

interface Block {
  kind: 'heading' | 'paragraph' | 'code' | 'list' | 'table' | 'quote' | 'hr';
  level?: number;
  text?: string;
  lang?: string;
  lines?: string[];
  ordered?: boolean;
  headers?: string[];
  rows?: string[][];
}

/** 解析内联语法为 React 节点 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // 依次匹配：行内代码、粗体、链接
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-i${index++}`;

    if (token.startsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.85em] text-primary"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      const linkMatch = /\[([^\]]+)\]\(([^)]+)\)/.exec(token);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        nodes.push(
          <a
            key={key}
            href={href}
            className="text-primary underline underline-offset-2 hover:no-underline"
            {...(href?.startsWith('http') ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
          >
            {label}
          </a>,
        );
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';

    // 代码块
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      i += 1; // 跳过结束的 ```
      blocks.push({ kind: 'code', lang, lines: codeLines });
      continue;
    }

    // 标题
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch?.[1] && headingMatch[2]) {
      blocks.push({
        kind: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i += 1;
      continue;
    }

    // 分隔线
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      blocks.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    // 表格
    if (line.includes('|') && (lines[i + 1] ?? '').includes('|')) {
      const headerLine = line;
      const separatorLine = lines[i + 1] ?? '';
      if (/^\s*\|?[\s:-]+\|/.test(separatorLine) || /^[\s|:-]+$/.test(separatorLine)) {
        const splitRow = (row: string) =>
          row
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((cell) => cell.trim());

        const headers = splitRow(headerLine);
        const rows: string[][] = [];
        i += 2;
        while (i < lines.length && (lines[i] ?? '').includes('|')) {
          rows.push(splitRow(lines[i] ?? ''));
          i += 1;
        }
        blocks.push({ kind: 'table', headers, rows });
        continue;
      }
    }

    // 引用
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').startsWith('>')) {
        quoteLines.push((lines[i] ?? '').replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'quote', lines: quoteLines });
      continue;
    }

    // 列表
    const listMatch = /^(\s*)([-*+]|\d+\.)\s+(.+)$/.exec(line);
    if (listMatch?.[3]) {
      const ordered = /^\d+\.$/.test(listMatch[2] ?? '');
      const items: string[] = [];
      while (i < lines.length) {
        const itemMatch = /^(\s*)([-*+]|\d+\.)\s+(.+)$/.exec(lines[i] ?? '');
        if (!itemMatch?.[3]) break;
        items.push(itemMatch[3]);
        i += 1;
      }
      blocks.push({ kind: 'list', ordered, lines: items });
      continue;
    }

    // 空行
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // 段落（连续非空行合并）
    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? '';
      if (
        !current.trim() ||
        current.startsWith('#') ||
        current.startsWith('```') ||
        current.startsWith('>') ||
        /^(\s*)([-*+]|\d+\.)\s+/.test(current)
      ) {
        break;
      }
      paragraphLines.push(current);
      i += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ kind: 'paragraph', text: paragraphLines.join(' ') });
    }
  }

  return blocks;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5\s-]/g, '')
    .replace(/\s+/g, '-');
}

export function extractHeadings(markdown: string): Heading[] {
  const headings: Heading[] = [];
  const seen = new Map<string, number>();

  for (const line of markdown.split('\n')) {
    const match = /^(#{1,3})\s+(.+)$/.exec(line);
    if (!match?.[1] || !match[2]) continue;

    const base = slugify(match[2].trim());
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);

    headings.push({
      level: match[1].length,
      text: match[2].trim(),
      id: count === 0 ? base : `${base}-${count}`,
    });
  }

  return headings;
}

export function MarkdownView({ markdown }: { markdown: string }) {
  const blocks = parseBlocks(markdown);
  const headingCounter = new Map<string, number>();

  return (
    <div className="space-y-4 leading-relaxed text-foreground/90">
      {blocks.map((block, index) => {
        const key = `b${index}`;

        if (block.kind === 'heading' && block.text) {
          const base = slugify(block.text);
          const seenCount = headingCounter.get(base) ?? 0;
          headingCounter.set(base, seenCount + 1);
          const id = seenCount === 0 ? base : `${base}-${seenCount}`;
          const level = block.level ?? 2;
          const className =
            level === 1
              ? 'mt-10 text-2xl font-bold tracking-tight first:mt-0'
              : level === 2
                ? 'mt-9 border-b border-border pb-2 text-xl font-semibold tracking-tight'
                : 'mt-6 text-base font-semibold';

          if (level === 1) {
            return (
              <h1 key={key} id={id} className={className}>
                {block.text}
              </h1>
            );
          }
          if (level === 2) {
            return (
              <h2 key={key} id={id} className={className}>
                {block.text}
              </h2>
            );
          }
          return (
            <h3 key={key} id={id} className={className}>
              {block.text}
            </h3>
          );
        }

        if (block.kind === 'code' && block.lines) {
          return (
            <div key={key} className="overflow-hidden rounded-lg border border-border bg-card">
              {block.lang && (
                <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {block.lang}
                  </span>
                </div>
              )}
              <pre className="overflow-x-auto p-4">
                <code className="font-mono text-[13px] leading-relaxed text-foreground/85">
                  {block.lines.join('\n')}
                </code>
              </pre>
            </div>
          );
        }

        if (block.kind === 'table' && block.headers && block.rows) {
          return (
            <div key={key} className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-secondary/60">
                  <tr>
                    {block.headers.map((header, hIndex) => (
                      <th
                        key={`${key}-h${hIndex}`}
                        className="px-3 py-2 text-left font-medium text-foreground"
                      >
                        {renderInline(header, `${key}-h${hIndex}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIndex) => (
                    <tr key={`${key}-r${rIndex}`} className="border-t border-border">
                      {row.map((cell, cIndex) => (
                        <td
                          key={`${key}-r${rIndex}c${cIndex}`}
                          className="px-3 py-2 text-muted-foreground"
                        >
                          {renderInline(cell, `${key}-r${rIndex}c${cIndex}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.kind === 'quote' && block.lines) {
          return (
            <blockquote
              key={key}
              className="border-l-2 border-primary/40 bg-primary/5 px-4 py-2 text-sm text-muted-foreground"
            >
              {block.lines.map((quoteLine, qIndex) => (
                <p key={`${key}-q${qIndex}`}>{renderInline(quoteLine, `${key}-q${qIndex}`)}</p>
              ))}
            </blockquote>
          );
        }

        if (block.kind === 'list' && block.lines) {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={key}
              className={cn(
                'space-y-1.5 pl-5 text-sm',
                block.ordered ? 'list-decimal' : 'list-disc',
              )}
            >
              {block.lines.map((item, itemIndex) => (
                <li key={`${key}-l${itemIndex}`} className="text-muted-foreground">
                  {renderInline(item, `${key}-l${itemIndex}`)}
                </li>
              ))}
            </ListTag>
          );
        }

        if (block.kind === 'hr') {
          return <hr key={key} className="my-8 border-border" />;
        }

        if (block.kind === 'paragraph' && block.text) {
          return (
            <p key={key} className="text-[15px] leading-7 text-foreground/80">
              {renderInline(block.text, key)}
            </p>
          );
        }

        return null;
      })}
    </div>
  );
}
