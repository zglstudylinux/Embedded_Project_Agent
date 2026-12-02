/**
 * 源码切块器
 *
 * RAGFlow 的通用切块器不理解代码结构，直接丢 zip 会切出语义碎片。
 * 这里按「文件 + 函数级」切块，并在每块头部注入路径与行号，
 * 使检索结果能定位到具体文件、具体行。
 */
import { BadRequestException } from '@nestjs/common';
import JSZip from 'jszip';

export interface CodeChunk {
  /** 所属文件相对路径 */
  path: string;
  /** 起始行号（1-based） */
  startLine: number;
  /** 结束行号（含） */
  endLine: number;
  /** 块内容（已注入路径头） */
  content: string;
}

/** 需要索引的源码扩展名 */
const CODE_EXTENSIONS = new Set([
  '.c', '.h', '.cc', '.cpp', '.cxx', '.hpp', '.hh',
  '.py', '.rs', '.go', '.s', '.S', '.asm',
  '.cmake', '.mk', '.ld', '.dts', '.dtsi',
  '.ino', '.yaml', '.yml', '.json', '.kconfig',
]);

/** 需要索引的文档扩展名 */
const DOC_EXTENSIONS = new Set(['.md', '.txt', '.rst']);

/** 明确排除的目录（构建产物、第三方、缓存） */
const EXCLUDED_DIRS = new Set([
  'node_modules', '.git', 'build', 'dist', 'out',
  '__pycache__', '.venv', 'venv', 'target',
  '.pio', '.vscode', '.idea', 'managed_components',
  'third_party', 'vendor', 'external',
]);

/** 单文件最大字节数（超过跳过，避免索引巨型生成文件） */
const MAX_FILE_BYTES = 512 * 1024;
/** 单块最大行数 */
const MAX_CHUNK_LINES = 120;
/** 单块最小行数（过短不单独成块，合并到上一块） */
const MIN_CHUNK_LINES = 8;
/** 总块数上限 */
const MAX_TOTAL_CHUNKS = 5000;

function isExcluded(path: string): boolean {
  const segments = path.split('/');
  return segments.some((segment) => EXCLUDED_DIRS.has(segment));
}

function extensionOf(path: string): string {
  const index = path.lastIndexOf('.');
  return index >= 0 ? path.slice(index).toLowerCase() : '';
}

/**
 * C 族语言的函数/结构体起始行判定。
 *
 * 简化策略：以「行首零缩进的标识符 + 返回类型... + (」或
 * 「struct/enum/typedef/class」开头的行为切点。
 * 不追求完整 AST，只需让块边界尽量落在函数边界上。
 */
function isCodeBoundary(line: string): boolean {
  if (!line || /^\s/.test(line)) return false;
  if (/^(struct|enum|union|typedef|class|namespace|template)\b/.test(line)) return true;
  // 函数定义：类型 + 名称 + 括号，允许修饰符
  return (
    /^(static\s+|inline\s+|extern\s+|const\s+|void\s+|int\s+|char\s+|float\s+|double\s+|bool\s+|size_t\s+|uint\d+_t\s+|int\d+_t\s+)/.test(
      line,
    ) && line.includes('(')
  );
}

/** Python 顶层 def/class */
function isPythonBoundary(line: string): boolean {
  return /^(def|class|async def)\s+\w+/.test(line);
}

/** 按代码结构切块 */
function chunkCode(path: string, source: string): CodeChunk[] {
  const lines = source.split('\n');
  const extension = extensionOf(path);
  const isPython = extension === '.py';

  const boundaries: number[] = [0];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (isPython ? isPythonBoundary(line) : isCodeBoundary(line)) {
      boundaries.push(i);
    }
  }

  const chunks: CodeChunk[] = [];

  const emit = (from: number, to: number) => {
    if (to <= from) return;
    const slice = lines.slice(from, to);
    const nonEmpty = slice.filter((line) => line.trim().length > 0).length;
    if (nonEmpty === 0) return;

    chunks.push({
      path,
      startLine: from + 1,
      endLine: to,
      content: formatChunk(path, from + 1, to, slice.join('\n')),
    });
  };

  for (let index = 0; index < boundaries.length; index += 1) {
    const from = boundaries[index] ?? 0;
    const nextBoundary = boundaries[index + 1] ?? lines.length;
    const blockLength = nextBoundary - from;

    if (blockLength <= MAX_CHUNK_LINES) {
      if (blockLength < MIN_CHUNK_LINES && chunks.length > 0) {
        // 太短：追加到上一块
        const previous = chunks[chunks.length - 1];
        if (previous && previous.endLine === from) {
          const merged = lines.slice(previous.startLine - 1, nextBoundary);
          if (merged.length <= MAX_CHUNK_LINES * 1.5) {
            previous.content = formatChunk(
              path,
              previous.startLine,
              nextBoundary,
              merged.join('\n'),
            );
            previous.endLine = nextBoundary;
            continue;
          }
        }
      }
      emit(from, nextBoundary);
      continue;
    }

    // 超长块：按行数硬切
    for (let start = from; start < nextBoundary; start += MAX_CHUNK_LINES) {
      emit(start, Math.min(start + MAX_CHUNK_LINES, nextBoundary));
    }
  }

  return chunks;
}

/** 注入文件路径与行号，让检索结果可定位 */
function formatChunk(path: string, startLine: number, endLine: number, body: string): string {
  const extension = extensionOf(path).replace('.', '') || 'text';
  return `### 文件: ${path}（第 ${startLine}-${endLine} 行）\n\n\`\`\`${extension}\n${body}\n\`\`\``;
}

/** 从 zip 提取可索引文件 */
export async function extractSourceChunks(
  buffer: Buffer,
  options: { maxChunks?: number } = {},
): Promise<{ chunks: CodeChunk[]; files: string[]; skipped: string[] }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer, { createFolders: false });
  } catch {
    throw new BadRequestException('源码包损坏或不是有效的 zip');
  }

  const maxChunks = options.maxChunks ?? MAX_TOTAL_CHUNKS;
  const chunks: CodeChunk[] = [];
  const files: string[] = [];
  const skipped: string[] = [];

  const entries = Object.entries(zip.files) as Array<[string, JSZip.JSZipObject]>;

  for (const [name, entry] of entries) {
    if (entry.dir) continue;

    // 安全：拒绝路径穿越
    const original =
      (entry as unknown as { unsafeOriginalName?: string }).unsafeOriginalName ?? name;
    if (original.split('/').some((seg) => seg === '..') || original.startsWith('/')) {
      throw new BadRequestException(`源码包包含非法路径（${original}）`);
    }

    if (isExcluded(name)) {
      skipped.push(name);
      continue;
    }

    const extension = extensionOf(name);
    if (!CODE_EXTENSIONS.has(extension) && !DOC_EXTENSIONS.has(extension)) {
      continue;
    }

    const content = await entry.async('string');
    const byteLength = Buffer.byteLength(content, 'utf8');
    if (byteLength > MAX_FILE_BYTES) {
      skipped.push(`${name}（超过 512KB）`);
      continue;
    }
    // 跳过明显的二进制/压缩数据
    if (content.includes('\u0000')) {
      skipped.push(`${name}（二进制）`);
      continue;
    }

    files.push(name);

    if (DOC_EXTENSIONS.has(extension)) {
      // 文档整体作为一个块（通常已有标题结构）
      chunks.push({
        path: name,
        startLine: 1,
        endLine: content.split('\n').length,
        content: formatChunk(name, 1, content.split('\n').length, content),
      });
    } else {
      chunks.push(...chunkCode(name, content));
    }

    if (chunks.length >= maxChunks) {
      throw new BadRequestException(
        `源码包切块数超过上限（${maxChunks}），请拆分为多个知识库或排除无关目录`,
      );
    }
  }

  if (chunks.length === 0) {
    throw new BadRequestException(
      '源码包中没有可索引的代码文件（支持 .c/.h/.cpp/.py/.rs/.md 等）',
    );
  }

  return { chunks, files, skipped };
}

/**
 * 把切块结果合并为一个 Markdown 文档上传给 RAGFlow。
 *
 * 为什么合并而不是逐块上传：RAGFlow 按文档解析再切块，
 * 逐块上传会产生大量小文档，管理成本高。合并后仍保留块边界标记，
 * 检索时能定位到具体文件与行号。
 */
export function chunksToMarkdown(chunks: CodeChunk[], projectName: string): string {
  const fileCount = new Set(chunks.map((chunk) => chunk.path)).size;

  const header = [
    `# ${projectName}`,
    '',
    `> 源码索引：${fileCount} 个文件，${chunks.length} 个代码块`,
    '> 每块标注了文件路径与行号范围，可直接定位。',
    '',
    '---',
    '',
  ].join('\n');

  return header + chunks.map((chunk) => chunk.content).join('\n\n---\n\n');
}

export { MAX_FILE_BYTES };
