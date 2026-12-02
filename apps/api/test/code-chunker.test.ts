/**
 * 源码切块器测试：验证切块边界、路径头注入与安全防护。
 */
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';

const SAMPLE_C = `#include <stdio.h>
#include "driver/spi_master.h"

#define LED_GPIO 2

static void led_init(void)
{
    gpio_reset_pin(LED_GPIO);
    gpio_set_direction(LED_GPIO, GPIO_MODE_OUTPUT);
}

static void led_toggle(void)
{
    static int level = 0;
    level = !level;
    gpio_set_level(LED_GPIO, level);
}

int app_main(void)
{
    led_init();
    while (1) {
        led_toggle();
        vTaskDelay(pdMS_TO_TICKS(500));
    }
    return 0;
}
`;

async function buildZip(files: Record<string, string>): Promise<Buffer> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) {
    zip.file(name, content);
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('源码切块器', () => {
  it('按函数边界切块并注入路径与行号', async () => {
    const { extractSourceChunks } = await import(
      '../src/modules/knowledge/code-chunker.js'
    );

    const buffer = await buildZip({ 'main/main.c': SAMPLE_C });
    const { chunks, files } = await extractSourceChunks(buffer);

    expect(files).toEqual(['main/main.c']);
    expect(chunks.length).toBeGreaterThan(0);

    const first = chunks[0]!;
    expect(first.path).toBe('main/main.c');
    // 块头必须含路径与行号范围，供检索定位
    expect(first.content).toContain('### 文件: main/main.c');
    expect(first.content).toMatch(/第 \d+-\d+ 行/);
    // 代码块语言标注
    expect(first.content).toContain('```c');
  });

  it('排除 build / node_modules / 第三方目录', async () => {
    const { extractSourceChunks } = await import(
      '../src/modules/knowledge/code-chunker.js'
    );

    const buffer = await buildZip({
      'src/app.c': 'int main(void) { return 0; }\n',
      'build/generated.c': 'int generated(void) { return 1; }\n',
      'node_modules/lib/index.c': 'int lib(void) { return 2; }\n',
      'third_party/sdk/driver.c': 'int drv(void) { return 3; }\n',
    });

    const { chunks, skipped } = await extractSourceChunks(buffer);
    const paths = new Set(chunks.map((chunk) => chunk.path));

    expect(paths.has('src/app.c')).toBe(true);
    expect(paths.has('build/generated.c')).toBe(false);
    expect(paths.has('node_modules/lib/index.c')).toBe(false);
    expect(paths.has('third_party/sdk/driver.c')).toBe(false);
    expect(skipped.length).toBe(3);
  });

  it('忽略二进制与非源码扩展名', async () => {
    const { extractSourceChunks } = await import(
      '../src/modules/knowledge/code-chunker.js'
    );

    const buffer = await buildZip({
      'src/app.c': 'int main(void) { return 0; }\n',
      'assets/logo.png': '\u0000\u0001binary',
      'data/table.csv': 'a,b,c\n',
    });

    const { chunks } = await extractSourceChunks(buffer);
    expect(chunks.every((chunk) => chunk.path.endsWith('.c'))).toBe(true);
  });

  it('拒绝路径穿越的源码包', async () => {
    const { extractSourceChunks } = await import(
      '../src/modules/knowledge/code-chunker.js'
    );

    const buffer = await buildZip({ '../../../etc/evil.c': 'int evil(void);\n' });

    await expect(extractSourceChunks(buffer)).rejects.toThrow(/非法路径/);
  });

  it('合并为 Markdown 时保留块边界', async () => {
    const { extractSourceChunks, chunksToMarkdown } = await import(
      '../src/modules/knowledge/code-chunker.js'
    );

    const buffer = await buildZip({ 'main/main.c': SAMPLE_C });
    const { chunks } = await extractSourceChunks(buffer);
    const markdown = chunksToMarkdown(chunks, 'esp32-demo');

    expect(markdown).toContain('# esp32-demo');
    expect(markdown).toMatch(/源码索引：1 个文件/);
    // 块之间用分隔线隔开，便于 RAGFlow 二次切块时识别边界
    expect(markdown).toContain('\n\n---\n\n');
  });

  it('超长文件按行数硬切', async () => {
    const { extractSourceChunks } = await import(
      '../src/modules/knowledge/code-chunker.js'
    );

    // 构造一个 400 行的巨型函数
    const body = Array.from({ length: 400 }, (_, i) => `    step_${i}();`).join('\n');
    const source = `void giant_function(void)\n{\n${body}\n}\n`;

    const buffer = await buildZip({ 'src/giant.c': source });
    const { chunks } = await extractSourceChunks(buffer);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      const lineCount = chunk.endLine - chunk.startLine + 1;
      expect(lineCount).toBeLessThanOrEqual(150);
    }
  });

  it('空包或无源码文件时报错', async () => {
    const { extractSourceChunks } = await import(
      '../src/modules/knowledge/code-chunker.js'
    );

    const buffer = await buildZip({ 'readme.png': '\u0000\u0001binary' });
    await expect(extractSourceChunks(buffer)).rejects.toThrow(/没有可索引/);
  });
});
