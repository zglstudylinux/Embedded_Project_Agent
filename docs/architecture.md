# 嵌入式平台架构

## 1. 定位

面向嵌入式开发者的学习与项目平台：

- **内容**：学习路线、实战项目、八股文、面试题（Markdown 驱动，后台可维护）
- **Agent**：熟悉自有开发板硬件的 AI 助手，支持工程模式与教学模式
- **知识库**：原理图、数据手册、项目源码的 RAG 检索，回答可溯源到页码与文件行号

## 2. 服务拓扑

```
浏览器 (Next.js 15)
   │
   ├── /api/*  ──rewrite──▶ NestJS :8000   （账号、内容、凭证、知识库管理）
   └── /agent/* ─rewrite──▶ FastAPI :8001  （SSE 对话、Agent 编排）

NestJS ──内部密钥──▶ FastAPI   （解封用户模型凭证）
FastAPI ──▶ RAGFlow :9380      （检索）
FastAPI ──▶ 厂商 API            （DeepSeek / GLM / Moonshot …）
NestJS/FastAPI ──▶ Postgres / Redis / MinIO
```

**为什么前后端分离两套后端**：Agent 的 PDF 解析、串口工具、LangGraph 生态在 Python 侧最成熟；账号与内容 CRUD 用 NestJS 的类型安全和模块化更稳。二者通过内部接口通信，职责边界清晰。

## 3. 目录职责

| 路径 | 职责 |
|---|---|
| `apps/web` | 页面渲染、SSE 消费、前端状态 |
| `apps/api` | 业务 CRUD、鉴权、封面生成、RAGFlow 入库调度 |
| `apps/agent` | Agent 循环、工具执行、模型调用、SSE 生产 |
| `packages/contracts` | SSE 事件与内容类型的唯一真源（Zod） |
| `docker/` | 本地基础设施编排 |
| `docs/` | 架构、内容规范、决策记录 |

## 4. 关键设计

### 4.1 鉴权

- 用户登录 → NestJS 签发 Access Token（15 分钟，内存）+ Refresh Token（7 天，HttpOnly Cookie）
- 调用 Agent → 前端先请求 `/api/agent/token` 换 5 分钟短时 JWT（`AGENT_JWT_SECRET` 共享密钥）
- 服务间 → `x-internal-key`（`INTERNAL_API_KEY`），仅内网可达

### 4.2 凭证加密（信封加密）

```
主密钥 (MASTER_KEY, 环境变量)
   └─ HKDF 派生 KEK
        └─ 包裹每行 DEK（wrappedDek）
             └─ AES-256-GCM 加密 api_key
```

- 数据库泄露无法解密（缺主密钥）
- 轮换主密钥只需重新包裹 DEK，无需重加密数据
- 明文仅在 Agent 进程内存中短暂存在，绝不回传前端

### 4.3 SSE 协议

事件类型由 `packages/contracts/src/sse.ts` 定义，Python 侧 `app/protocol.py` 严格镜像。

```
run.start → (message.delta | reasoning.delta | tool.call | tool.result
             | artifact.update | todo.update | citation)* → usage → run.end
```

前端用 `parseAgentEvent()` 逐行解析，未知类型自动丢弃（向前兼容）。

### 4.4 RAGFlow 集成

- 三个数据集：硬件资料、项目源码文档、用户上传
- PDF/手册：直传 RAGFlow，DeepDoc 负责版面分析与表格识别
- **源码**：按文件切块，块头注入 `路径 + 行号`，保证可定位
- 检索返回 `positions[0]` 即页码 → `[手册.pdf p.12]`
- 评分阈值 0.2 起调，混合检索权重 0.7（关键词优先于向量，对型号/引脚更友好）

### 4.5 双模式

| | 工程模式 | 教学模式 |
|---|---|---|
| 目标 | 交付可编译工程 | 建立底层理解 |
| 流程 | 澄清→方案→拆解→实现→导出 | 拆解→引导→检查点→对照→追问 |
| 产物 | 文件树 + zip | 知识点清单 + 练习 |
| 提示词 | `ENGINEERING_PROMPT` | `TEACHING_PROMPT` |

两者共用同一套工具（文件、检索、任务清单），差异只在提示词与产出契约。

## 5. 数据模型要点

- 所有用户态表带 `user_id`，服务层强制过滤
- `content_entries` 用 `(type, slug)` 联合唯一，天然支持幂等重传
- `documents.ragflow_doc_id` 与 RAGFlow 一一映射
- `usage_ledger` 记录每次调用的 token 与估算成本

## 6. 扩展点

新增内容类型：在 `ContentType` 枚举加值 + 路由分组 + 封面模板。

新增 Agent 工具：在 `ToolRegistry._register_builtin()` 注册，自动出现在 function calling schema。

新增模型厂商：在 `PROVIDERS` 加 `ProviderSpec`，前端下拉自动读取。

新增业务模块：NestJS 建 `modules/<name>/`，在 `AppModule` 注册，前端加路由分组。
