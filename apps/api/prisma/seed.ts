/**
 * 种子数据：知识库分区 + 管理员账号 + 示例内容。
 * 运行：pnpm db:seed
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Prisma CLI 会自动加载 .env，但 tsx 直接运行不会
for (const candidate of ['.env.local', '.env', '../../.env.local', '../../.env']) {
  const path = resolve(process.cwd(), candidate);
  if (existsSync(path)) {
    config({ path, override: false });
  }
}

const prisma = new PrismaClient();

const KB_SEEDS = [
  {
    slug: 'kb-official-hardware',
    name: '开发板硬件资料',
    description: '原理图、芯片数据手册、参考手册',
  },
  {
    slug: 'kb-official-projects',
    name: '项目源码与文档',
    description: '项目源码、BOM、调试记录、项目文档',
  },
  {
    slug: 'kb-user-uploads',
    name: '用户上传',
    description: '后续开放的用户自建知识库',
  },
];

const SAMPLE_ROADMAP = `---
title: ESP32 从点亮 LED 到 FreeRTOS 多任务
slug: esp32-from-blink-to-rtos
type: roadmap
category: ESP32
tags: [ESP32, 入门, FreeRTOS]
summary: 12 个阶段的完整学习路径，每阶段都有可验收的产出物。
order: 10
cover: auto
---

## 阶段一：环境与工具链

安装 ESP-IDF，跑通 \`hello_world\` 示例，理解 \`idf.py build / flash / monitor\` 三个命令。

**验收标准**：能在串口看到启动日志，并说出日志里每一行的含义。

## 阶段二：GPIO 与第一个 LED

从寄存器视角理解 GPIO 输出：为什么 \`gpio_set_level\` 最终写的是 \`GPIO_OUT_W1TS_REG\`。

**验收标准**：不看示例代码，独立写出 LED 闪烁程序。

## 阶段三：中断与按键

按键消抖的三种方案：延时轮询、定时器扫描、硬件 RC 滤波。理解为什么 ISR 里不能调用 \`vTaskDelay\`。

**验收标准**：能解释 \`IRAM_ATTR\` 的作用。
`;

const SAMPLE_ARTICLE = `---
title: 中断上下半部：为什么 ISR 里不能睡眠
slug: interrupt-top-bottom-half
type: article
category: 操作系统
tags: [中断, RTOS, 并发]
summary: 从内核调度器视角解释中断上下文限制，以及下半部的三种实现。
order: 10
cover: auto
---

## 问题的本质

ISR 运行在中断上下文中，此时调度器被挂起。如果 ISR 调用可能阻塞的函数：

1. 调度器无法切换到其他任务
2. 中断嵌套层数耗尽导致栈溢出
3. 临界区被无限延长，实时性崩溃

## 三种下半部机制

| 机制 | 上下文 | 能否睡眠 | 适用场景 |
| --- | --- | --- | --- |
| 软中断 | 中断 | 否 | 高频、短小的处理 |
| tasklet | 中断 | 否 | 同软中断，但可动态创建 |
| 工作队列 | 进程 | **是** | 需要阻塞的操作 |

## 裸机环境怎么办

裸机没有下半部概念，通常用「置标志位 + 主循环轮询」模拟：

\`\`\`c
static volatile bool g_button_pressed = false;

void IRAM_ATTR gpio_isr_handler(void *arg) {
    g_button_pressed = true;  // 只置位，不做其他事
}

void app_main(void) {
    while (1) {
        if (g_button_pressed) {
            g_button_pressed = false;
            handle_button();  // 耗时逻辑放这里
        }
        vTaskDelay(pdMS_TO_TICKS(10));
    }
}
\`\`\`
`;

const SAMPLE_INTERVIEW = `---
title: volatile 到底解决什么问题？
slug: volatile-keyword
type: interview
category: C 语言
tags: [C 语言, 高频]
summary: 从编译器优化、内存可见性、指令重排三个角度拆解高频面试题。
order: 10
cover: auto
source_url: https://mianbao.zutils.cn/
---

## 标准答案

\`volatile\` 告诉编译器：这个变量可能被程序之外的因素改变，每次访问都必须从内存读取，不要缓存到寄存器，也不要优化掉看似冗余的读写。

## 它不能解决什么

**不能保证原子性**。\`volatile int counter; counter++;\` 在多核下依然有竞态。

**不能替代内存屏障**。它不阻止 CPU 乱序执行，也不保证与其他变量的顺序。

## 追问链

1. 为什么中断服务程序里共享的变量要加 \`volatile\`？
2. \`volatile\` 和 \`const\` 能同时用吗？什么场景？
3. 内存映射 IO 寄存器为什么必须 \`volatile\`？
`;

async function main() {
  console.log('开始写入种子数据…');

  // 知识库分区
  for (const kb of KB_SEEDS) {
    await prisma.knowledgeBase.upsert({
      where: { slug: kb.slug },
      create: {
        slug: kb.slug,
        name: kb.name,
        description: kb.description,
        ragflowDatasetId: kb.slug,
        official: true,
      },
      update: { name: kb.name, description: kb.description },
    });
  }
  console.log(`✓ 知识库分区 ${KB_SEEDS.length} 个`);

  // 管理员账号
  const adminPhone = process.env.SEED_ADMIN_PHONE ?? '13800000000';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'admin12345';
  const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });

  await prisma.user.upsert({
    where: { phone: adminPhone },
    create: {
      phone: adminPhone,
      passwordHash,
      nickname: '管理员',
      role: 'admin',
    },
    update: { role: 'admin' },
  });
  console.log(`✓ 管理员账号：${adminPhone} / ${adminPassword}`);

  // 示例内容
  const samples = [
    { type: 'roadmap' as const, slug: 'esp32-from-blink-to-rtos', raw: SAMPLE_ROADMAP },
    { type: 'article' as const, slug: 'interrupt-top-bottom-half', raw: SAMPLE_ARTICLE },
    { type: 'interview' as const, slug: 'volatile-keyword', raw: SAMPLE_INTERVIEW },
  ];

  for (const sample of samples) {
    const existing = await prisma.contentEntry.findUnique({
      where: { type_slug: { type: sample.type, slug: sample.slug } },
    });
    if (existing) {
      console.log(`- 跳过已存在内容：${sample.slug}`);
      continue;
    }

    // 简单解析 frontmatter（种子数据用，实际逻辑在 ContentService）
    const { default: matter } = await import('gray-matter');
    const parsed = matter(sample.raw);

    await prisma.contentEntry.create({
      data: {
        type: sample.type,
        slug: sample.slug,
        title: parsed.data.title,
        summary: parsed.data.summary,
        category: parsed.data.category,
        tags: parsed.data.tags ?? [],
        body: parsed.content.trim(),
        headings: [],
        sourceUrl: parsed.data.source_url ?? null,
        sortOrder: parsed.data.order ?? 0,
        status: 'published',
        publishedAt: new Date(),
      },
    });
    console.log(`✓ 示例内容：${parsed.data.title}`);
  }

  console.log('种子数据写入完成。');
}

main()
  .catch((error) => {
    console.error('种子数据写入失败：', error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
