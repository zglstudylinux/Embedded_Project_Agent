# 嵌入式开发者平台

面向嵌入式开发者的学习与项目平台：**学习路线 · 实战项目 · 八股文 · 面试题 · 嵌入式项目 Agent**。

Agent 不只做通用对话 —— 它读过自家开发板的原理图与芯片手册，能出方案、写驱动、带人从底层原理学到实现。

## 功能

| 模块 | 状态 | 说明 |
|---|---|---|
| 首页 | ✅ | 品牌介绍、能力矩阵、项目精选、双模式演示 |
| 账号体系 | ✅ | 手机号注册、密码登录、Token 刷新与轮换 |
| 内容中心 | ✅ | Markdown 上传、自动封面、分类/搜索 |
| 项目展示 | ✅ | 封面 + 参数表 + 购买外链 + Agent 上下文注入 |
| Agent 工作台 | ✅ | SSE 流式、双模式、工具调用、产物面板 |
| 知识库 | ✅ | RAGFlow 接入、页码引用、源码切块 |
| 模型凭证 | ✅ | 信封加密、多厂商、每用户独立 Key |

## 技术栈

- **前端**：Next.js 15 (App Router) · React 19 · Tailwind CSS 4 · TypeScript
- **后端**：NestJS 11 · Prisma 6 · PostgreSQL 16
- **Agent**：FastAPI · OpenAI 兼容协议 · SSE
- **RAG**：RAGFlow（Apache-2.0）
- **基础设施**：Redis · MinIO · Docker Compose
- **工程**：pnpm workspace · Turborepo · Biome · Vitest · pytest

## 快速开始

### 1. 环境要求

| 依赖 | 版本 | 说明 |
|---|---|---|
| Node.js | ≥ 20 | 前端与后端 |
| pnpm | ≥ 9 | 包管理 |
| Python | 3.11 / 3.12 | Agent 运行时（**3.12 否则需注意 `type` 语句兼容**） |
| Docker Desktop | 最新 | Postgres / Redis / MinIO / RAGFlow |

### 2. 启动基础设施

```bash
# 数据库、缓存、对象存储
docker compose -f docker/docker-compose.yml up -d

# RAGFlow（独立编排，首次约需 2-3 分钟）
docker compose -f docker/ragflow/docker-compose.yml up -d
```

访问 RAGFlow 管理界面 `http://127.0.0.1:9380`，注册管理员 → 配置 embedding 与 rerank 模型 → 在 API 页面生成 Key。

### 3. 配置环境变量

```bash
cp .env.example .env
```

生成安全密钥：

```bash
node -e "const c=require('crypto');console.log('MASTER_KEY='+c.randomBytes(32).toString('base64'))"
node -e "const c=require('crypto');console.log('JWT_ACCESS_SECRET='+c.randomBytes(32).toString('hex'))"
node -e "const c=require('crypto');console.log('AGENT_JWT_SECRET='+c.randomBytes(32).toString('hex'))"
node -e "const c=require('crypto');console.log('INTERNAL_API_KEY='+c.randomBytes(24).toString('hex'))"
```

把这些值填入 `.env`。

### 4. 初始化数据库

```bash
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed      # 写入管理员账号与示例内容
```

默认管理员：`13800000000` / `admin12345`（可在 `.env` 用 `SEED_ADMIN_PHONE` 覆盖）。

### 5. 启动开发服务

```bash
# 终端 1：前端
pnpm dev:web

# 终端 2：后端
pnpm dev:api

# 终端 3：Agent
pnpm dev:agent
```

访问 `http://127.0.0.1:3000`。

## 使用流程

1. **注册**：首页 → 免费注册 → 手机号 + 验证码（本地 Mock，控制台打印）
2. **配置模型**：登录后 → 设置 → 添加 API Key（DeepSeek / GLM / Moonshot 等）
3. **上传内容**（管理员）：后台 → 内容管理 → 上传 `.md` 或 `.zip`
4. **建知识库**（管理员）：后台 → 知识库 → 上传原理图 PDF / 芯片手册 / 源码 zip
5. **用 Agent**：Agent 工作台 → 选模式 → 提需求

## 已验证的完整链路

| 功能 | 状态 | 验证方式 |
|---|---|---|
| 手机号注册 + 验证码 | ✅ | Mock 短信，验证码入库可查 |
| 密码登录 + JWT | ✅ | 登录返回 237 字符 token，`/users/me` 手机号脱敏 |
| 凭证信封加密 | ✅ | 数据库存密文，接口只返回 `sk-t****klmn` |
| 内容上传 + 自动封面 | ✅ | 1200×630 PNG 实际生成（70KB） |
| 内容列表/搜索/分类/详情 | ✅ | 种子数据渲染，Markdown + 目录高亮 |
| 知识库入库 | ✅ | Markdown 切块 3 个，向量化成功 |
| 混合检索 | ✅ | 「SPI2 时钟引脚」命中 GPIO6/FSPICLK |
| Agent 检索工具 | ✅ | 端到端调用内部接口命中 |
| Agent SSE 流式 | ✅ | `run.start → run.end`，错误准确透传 |
| 管理后台 | ✅ | 内容/知识库/项目三板块 |

## 本地开发（一键启动）

本机使用 **WSL2 Ubuntu 24.04 + 原生 Docker Engine**（非 Docker Desktop）。

```bash
# 基础设施一键启动（检查 WSL/Docker、同步 IP、起容器、等健康）
node scripts/dev-up.mjs
```

输出会提示后续三个服务的启动命令。若数据库周期性断开：

```bash
node scripts/dev-health.mjs --watch   # 每 30 秒自愈
```

**为什么需要这些脚本**：WSL2 在 Windows 空闲时会回收虚拟机，导致 Docker
服务重启、容器短暂中断、虚拟网卡 IP 变化。应用层已用 `PrismaService.withRetry`
自动重连，脚本负责环境层面的自愈。

详见 [docs/wsl-docker-setup.md](docs/wsl-docker-setup.md) 与 [docs/deployment.md](docs/deployment.md)。

## 项目结构

```
.
├── apps/
│   ├── web/           Next.js 前端
│   ├── api/           NestJS 后端
│   └── agent/         Python Agent 运行时
├── packages/
│   └── contracts/     SSE 与内容类型契约（唯一真源）
├── docker/            基础设施编排
└── docs/              架构文档与内容规范
```

详见 [docs/architecture.md](docs/architecture.md)。

## 内容上传规范

所有内容（学习路线 / 八股文 / 面试题）通过 Markdown 上传，frontmatter 规范见 [docs/content-template.md](docs/content-template.md)。

## 脚本

| 命令 | 作用 |
|---|---|
| `pnpm dev:web` | 前端开发服务器（:3000） |
| `pnpm dev:api` | 后端开发服务器（:8000） |
| `pnpm dev:agent` | Agent 服务（:8001） |
| `pnpm typecheck` | 全量类型检查 |
| `pnpm lint` | Biome 检查 |
| `pnpm test` | 单元测试 |
| `pnpm db:migrate` | 数据库迁移 |
| `pnpm db:seed` | 种子数据 |
| `pnpm db:studio` | Prisma Studio |

## 部署

内部使用阶段可先单机部署：

```bash
docker compose -f docker/docker-compose.yml up -d
pnpm build
# NestJS 与 Next.js 用 pm2 / systemd 托管
```

上腾讯云时需补充：ICP 备案、生成式 AI 服务备案、内容安全审核接入。

## License

[MIT](LICENSE)
