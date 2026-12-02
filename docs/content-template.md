# 内容模板规范

所有内容模块（学习路线 / 八股文 / 面试题）都通过上传 Markdown 驱动。
本文件定义 frontmatter 规范，上传时会被 Zod schema 严格校验。

## 文件命名

```
<slug>.md
```

`slug` 必须与 frontmatter 中的 `slug` 字段一致，小写 kebab-case，例如：

```
esp32-from-blink-to-rtos.md
interrupt-top-bottom-half.md
```

## Frontmatter 字段

```yaml
---
title: ESP32 从点亮 LED 到 FreeRTOS 多任务   # 必填，最多 200 字符
slug: esp32-from-blink-to-rtos                # 必填，小写 kebab-case
type: roadmap                                 # 必填：roadmap | article | interview
category: ESP32                               # 可选，用于分类侧边栏
tags: [ESP32, 入门, FreeRTOS]                 # 可选，最多 20 个，每个 ≤30 字符
summary: 一句话摘要                            # 可选，用于列表卡片与 SEO
order: 10                                     # 可选，排序权重，越小越靠前
cover: auto                                   # 可选，auto=自动生成 / 或填图片 URL
source_url: https://example.com/original       # 可选，面试题原文链接
status: published                             # 可选：draft | published | archived
---
```

## 字段详解

| 字段 | 必填 | 说明 |
|---|---|---|
| `title` | ✅ | 页面标题、封面主文案、SEO title |
| `slug` | ✅ | URL 路径末段，`(type, slug)` 联合唯一；重传同 slug 视为更新 |
| `type` | ✅ | 决定归属模块与封面模板 |
| `category` | ❌ | 列表页分类筛选依据 |
| `tags` | ❌ | 标签，用于筛选与封面装饰 |
| `summary` | ❌ | 列表卡片摘要，不填自动截取正文前 120 字 |
| `order` | ❌ | 同类型内排序，默认 0 |
| `cover` | ❌ | 默认 `auto`，由 CoverService 生成 1200×630 PNG |
| `source_url` | ❌ | 面试题显示「查看原文」按钮 |
| `status` | ❌ | 默认 `published`；`draft` 不进列表 |

## 正文规范

### 学习路线（roadmap）

用二级标题划分阶段，每阶段包含「知识点 + 验收标准」：

```markdown
## 阶段一：环境与工具链

正文…

**验收标准**：能独立完成 XXX。
```

### 八股文（article）

用二级标题划分主题，代码块标注语言：

````markdown
```c
 int main(void) { return 0; }
```
````

### 面试题（interview）

推荐结构：标准答案 → 深入解析 → 追问链。

```markdown
## 标准答案
## 它不能解决什么
## 追问链
```

## 封面生成规则

`cover: auto` 时按 `type` 选择模板：

| type | 模板 | 视觉元素 |
|---|---|---|
| roadmap | 路径节点 | 阶段圆点 + 连线 + 主标题 |
| article | 书页 + 标签 | 左侧色块 + 标题 + tags |
| interview | 问答卡片 | Q 标记 + 标题 + category |
| 项目 | 芯片 + 板卡 | 芯片轮廓 + 板卡型号 |

自动取主题色：按 `category` 哈希到预设色板，保证同分类视觉一致。

## 批量上传

把多个 `.md` 打包为 `.zip` 上传，系统会：

1. 拒绝路径穿越（`../`）与绝对路径
2. 忽略 `__MACOSX/` 与隐藏目录
3. 限制总解压体积 80MB、文件数 200、单文件 2MB
4. 逐个解析，返回成功/失败明细

## 上传后

- 列表页与详情页立即可见（`status=published`）
- 封面异步生成，URL 固定为 `/covers/<type>/<slug>.png`
- 重传同一 `(type, slug)` 会覆盖正文并保留原有发布时间
