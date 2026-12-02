/**
 * 封面生成器：satori 渲染 SVG → resvg 转 PNG。
 *
 * 4 套模板按内容类型选择，主题色由 category 哈希决定，
 * 保证同分类视觉一致。输出 1200×630（OG 图标准尺寸）。
 */
import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface CoverInput {
  type: 'roadmap' | 'article' | 'interview' | 'project';
  title: string;
  category?: string | null;
  tags?: string[];
  subtitle?: string | null;
}

/** satori 字体描述 */
interface FontData {
  name: string;
  data: Buffer;
  weight: 400 | 700;
  style: 'normal';
}

/** 主题色板：按 category 哈希稳定选取 */
const PALETTES = [
  { accent: '#2dd4bf', accentSoft: 'rgba(45,212,191,0.14)', label: 'PCB 绿' },
  { accent: '#f0a04b', accentSoft: 'rgba(240,160,75,0.14)', label: '铜箔金' },
  { accent: '#a78bfa', accentSoft: 'rgba(167,139,250,0.14)', label: '信号紫' },
  { accent: '#60a5fa', accentSoft: 'rgba(96,165,250,0.14)', label: '逻辑蓝' },
  { accent: '#f472b6', accentSoft: 'rgba(244,114,182,0.14)', label: '时钟粉' },
];

const TYPE_LABEL: Record<CoverInput['type'], string> = {
  roadmap: '学习路线',
  article: '八股文',
  interview: '面试题',
  project: '实战项目',
};

function pickPalette(category?: string | null) {
  if (!category) return PALETTES[0]!;
  let hash = 0;
  for (let i = 0; i < category.length; i += 1) {
    hash = (hash * 31 + category.charCodeAt(i)) % 997;
  }
  return PALETTES[hash % PALETTES.length]!;
}

const CJK_RE = /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/;
const WIDE_CHAR_UNITS = 2;

/** 字符显示宽度（中文/全角算 2，其余算 1） */
function charUnits(char: string): number {
  return CJK_RE.test(char) ? WIDE_CHAR_UNITS : 1;
}

function textUnits(text: string): number {
  let total = 0;
  for (const char of text) total += charUnits(char);
  return total;
}

/**
 * 标题折行：优先在空格（英文单词边界）断开，其次在任意字符处断开，
 * 避免出现 "FreeRT/OS" 这类把单词劈开的断行。
 */
function wrapTitle(title: string, maxUnitsPerLine: number, maxLines: number): string[] {
  const trimmed = title.trim();
  if (!trimmed) return [''];

  // 按空格拆成 token；中文没有空格，整段作为一个 token 再逐字切
  const tokens = trimmed.split(/(\s+)/).filter((t) => t.length > 0);
  const lines: string[] = [];
  let current = '';

  const pushLine = () => {
    if (current.trim()) lines.push(current.trim());
    current = '';
  };

  for (const token of tokens) {
    if (lines.length >= maxLines) break;

    const candidate = current + token;
    if (textUnits(candidate) <= maxUnitsPerLine) {
      current = candidate;
      continue;
    }

    // 放不下：先收尾当前行
    if (current.trim()) {
      pushLine();
      if (lines.length >= maxLines) break;
    }

    // 单个 token 本身超长（如中文长句）→ 逐字硬切
    if (textUnits(token) > maxUnitsPerLine && !/^\s+$/.test(token)) {
      let chunk = '';
      for (const char of token) {
        if (textUnits(chunk) + charUnits(char) > maxUnitsPerLine && chunk) {
          lines.push(chunk);
          chunk = '';
          if (lines.length >= maxLines) break;
        }
        chunk += char;
      }
      current = chunk;
    } else if (!/^\s+$/.test(token)) {
      current = token;
    }
  }

  if (current.trim() && lines.length < maxLines) lines.push(current.trim());

  // 超出行数限制时，末行加省略号
  if (lines.length === maxLines) {
    const consumed = lines.join('').replace(/\s/g, '');
    const normalized = trimmed.replace(/\s/g, '');
    if (consumed.length < normalized.length) {
      const last = lines[maxLines - 1] ?? '';
      lines[maxLines - 1] = `${last.slice(0, Math.max(0, last.length - 1))}…`;
    }
  }

  return lines;
}

@Injectable()
export class CoverService {
  private readonly logger = new Logger(CoverService.name);
  private fontCache: FontData[] | null = null;

  /** 加载中文字体（satori 必须至少有一个字体才能排版） */
  private loadFonts(): FontData[] {
    if (this.fontCache) return this.fontCache;

    const fontDir = join(process.cwd(), 'assets', 'fonts');
    const candidates = [
      { name: 'Noto Sans SC', file: 'NotoSansSC-Regular.ttf', weight: 400 as const },
      { name: 'Noto Sans SC', file: 'NotoSansSC-Bold.ttf', weight: 700 as const },
    ];

    const fonts: FontData[] = [];
    for (const candidate of candidates) {
      const fontPath = join(fontDir, candidate.file);
      if (!existsSync(fontPath)) continue;

      fonts.push({
        name: candidate.name,
        data: readFileSync(fontPath),
        weight: candidate.weight,
        style: 'normal',
      });
    }

    if (fonts.length === 0) {
      this.logger.warn(
        `未找到中文字体，请下载 NotoSansSC-Regular.ttf 到 ${fontDir}（封面将降级为纯色占位）`,
      );
      this.fontCache = [];
      return this.fontCache;
    }

    this.fontCache = fonts;
    return fonts;
  }

  /** 延迟加载依赖：satori/resvg 是可选依赖，未安装时降级 */
  private async loadDeps() {
    try {
      const [{ default: satori }, { Resvg }] = await Promise.all([
        import('satori'),
        import('@resvg/resvg-js'),
      ]);
      return { satori, Resvg };
    } catch {
      this.logger.warn(
        'satori / @resvg/resvg-js 未安装，封面生成已跳过。安装：pnpm --filter @ep/api add satori @resvg/resvg-js',
      );
      return null;
    }
  }

  /** 生成封面 PNG，失败返回 null（不阻塞内容上传） */
  async generate(input: CoverInput): Promise<Buffer | null> {
    const deps = await this.loadDeps();
    if (!deps) return null;

    const fonts = this.loadFonts();
    if (fonts.length === 0) return null;

    const { satori, Resvg } = deps;
    const palette = pickPalette(input.category);
    // 26 个显示单位 ≈ 13 个汉字，正好填满 1056px 可用宽度
    const lines = wrapTitle(input.title, 26, 3);

    const markup = this.buildMarkup(input, palette, lines);

    try {
      const svg = await satori(markup as never, {
        width: 1200,
        height: 630,
        fonts,
      });

      const resvg = new Resvg(svg, {
        fitTo: { mode: 'width', value: 1200 },
        background: '#0b0f14',
      });

      return Buffer.from(resvg.render().asPng());
    } catch (error) {
      this.logger.warn(
        `封面生成失败：${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private buildMarkup(
    input: CoverInput,
    palette: (typeof PALETTES)[number],
    lines: string[],
  ): Record<string, unknown> {
    const tagText = (input.tags ?? []).slice(0, 4).join('  ·  ');

    return {
      type: 'div',
      props: {
        style: {
          width: '1200px',
          height: '630px',
          // 关键：CSS 默认 content-box 会让 1200px + padding 溢出画布
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          // 用背景渐变代替绝对定位光晕：satori 对 absolute 子元素会当作 flex item，导致溢出
          backgroundImage: `radial-gradient(circle at 92% 8%, ${palette.accentSoft} 0%, transparent 45%)`,
          backgroundColor: '#0b0f14',
          fontFamily: 'Noto Sans SC',
          overflow: 'hidden',
        },
        children: [
          // 顶栏
          {
            type: 'div',
            props: {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              },
              children: [
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      gap: '14px',
                    },
                    children: [
                      {
                        type: 'div',
                        props: {
                          style: {
                            width: '10px',
                            height: '34px',
                            borderRadius: '4px',
                            background: palette.accent,
                          },
                        },
                      },
                      {
                        type: 'div',
                        props: {
                          style: {
                            fontSize: '22px',
                            color: palette.accent,
                            letterSpacing: '4px',
                            fontWeight: 600,
                          },
                          children: TYPE_LABEL[input.type],
                        },
                      },
                    ],
                  },
                },
                {
                  type: 'div',
                  props: {
                    style: { fontSize: '18px', color: '#4b5563', letterSpacing: '2px' },
                    children: 'EMBEDDED PLATFORM',
                  },
                },
              ],
            },
          },
          // 主标题
          {
            type: 'div',
            props: {
              style: {
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                flex: '1',
                justifyContent: 'center',
              },
              children: lines.map((line) => ({
                type: 'div',
                props: {
                  style: {
                    fontSize: '60px',
                    lineHeight: 1.3,
                    fontWeight: 700,
                    color: '#f3f4f6',
                    letterSpacing: '-1px',
                  },
                  children: line,
                },
              })),
            },
          },
          // 底部信息
          {
            type: 'div',
            props: {
              style: {
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
              },
              children: [
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    },
                    children: [
                      ...(input.category
                        ? [
                            {
                              type: 'div',
                              props: {
                                style: {
                                  display: 'inline-flex',
                                  padding: '6px 16px',
                                  borderRadius: '9999px',
                                  border: `1px solid ${palette.accent}`,
                                  color: palette.accent,
                                  fontSize: '18px',
                                  width: 'fit-content',
                                },
                                children: input.category,
                              },
                            },
                          ]
                        : []),
                      ...(tagText
                        ? [
                            {
                              type: 'div',
                              props: {
                                style: {
                                  fontSize: '18px',
                                  color: '#6b7280',
                                  letterSpacing: '1px',
                                },
                                children: tagText,
                              },
                            },
                          ]
                        : []),
                    ],
                  },
                },
                {
                  type: 'div',
                  props: {
                    style: {
                      fontSize: '16px',
                      color: '#374151',
                      letterSpacing: '3px',
                    },
                    children: 'ESP32 · T113 · RK · STM32',
                  },
                },
              ],
            },
          },
        ],
      },
    };
  }
}
