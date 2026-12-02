/**
 * 从 zip 中安全提取 Markdown 文件。
 *
 * 防护点：
 * - 限制总解压大小（zip bomb）
 * - 限制文件数与单文件大小
 * - 拒绝路径穿越（../）与绝对路径
 * - 只接受 .md
 */
import { BadRequestException } from '@nestjs/common';
import JSZip from 'jszip';

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 单文件 20MB
const MAX_UNCOMPRESSED = 80 * 1024 * 1024; // 解压后上限 80MB
const MAX_FILES = 200;
const MAX_MD_BYTES = 2 * 1024 * 1024; // 单个 md 2MB

function isSafePath(path: string): boolean {
  // 拒绝路径穿越片段（JSZip 可能已规范化，仍需按段检查）
  const segments = path.split('/');
  if (segments.some((seg) => seg === '..' || seg === '.')) return false;
  if (path.includes('\\')) return false;
  if (path.startsWith('/') || /^[a-zA-Z]:/.test(path)) return false;
  if (path.includes('\0')) return false;
  return true;
}

export async function extractMarkdownFiles(
  buffer: Buffer,
): Promise<Array<{ content: string; name: string }>> {
  let zip: JSZip;
  try {
    // createFolders: false 才会在 JSZipObject 上保留 unsafeOriginalName，
    // 否则 ../ 会被静默规范化，无法检测路径穿越
    zip = await JSZip.loadAsync(buffer, { createFolders: false });
  } catch {
    throw new BadRequestException('zip 文件损坏或格式不正确');
  }

  // 第一道防线：检查压缩包内所有条目的原始路径
  for (const entry of Object.values(zip.files)) {
    const original =
      (entry as unknown as { unsafeOriginalName?: string }).unsafeOriginalName ?? entry.name;

    if (!isSafePath(original)) {
      throw new BadRequestException(`zip 中包含非法路径（${original}），已拒绝处理`);
    }
  }

  const entries = Object.entries(zip.files).filter(([name, entry]) => {
    if (entry.dir) return false;
    if (!name.toLowerCase().endsWith('.md')) return false;
    if (!isSafePath(name)) return false;
    // 忽略 macOS 元数据与隐藏目录
    if (name.startsWith('__MACOSX/') || name.split('/').some((p) => p.startsWith('.'))) {
      return false;
    }
    return true;
  }) as Array<[string, JSZip.JSZipObject]>;

  if (entries.length === 0) {
    throw new BadRequestException('zip 中没有 .md 文件');
  }
  if (entries.length > MAX_FILES) {
    throw new BadRequestException(`zip 中 Markdown 文件过多（上限 ${MAX_FILES} 个）`);
  }

  let totalBytes = 0;
  const files: Array<{ content: string; name: string }> = [];

  for (const [name, entry] of entries) {
    const content = await entry.async('string');
    totalBytes += Buffer.byteLength(content, 'utf8');

    if (totalBytes > MAX_UNCOMPRESSED) {
      throw new BadRequestException('zip 解压后体积超出上限，请拆分上传');
    }
    if (Buffer.byteLength(content, 'utf8') > MAX_MD_BYTES) {
      throw new BadRequestException(`${name} 超过单文件大小上限（2MB）`);
    }

    files.push({ content, name });
  }

  return files;
}
