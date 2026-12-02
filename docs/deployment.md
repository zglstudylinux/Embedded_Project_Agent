# 部署与上线

## 一、本地开发环境（已就绪）

### 架构

```
Windows
  ├── Node.js 24 + pnpm      apps/web (3000) / apps/api (8000)
  ├── Python 3.11 + venv     apps/agent (8001)
  └── WSL2 Ubuntu 24.04
        └── Docker Engine
              ├── Postgres 16 + pgvector  (5432)
              └── Redis 7                 (6379)
```

### 启动顺序

```bash
# 1. 基础设施（在 WSL 内）
wsl -d Ubuntu-24.04 -u root
docker start ep-postgres ep-redis

# 2. 同步 WSL IP（每次 WSL 重启后）
node scripts/sync-wsl-ip.mjs

# 3. 后端
cd apps/api && node dist/main.js        # 或 pnpm dev

# 4. 前端
cd apps/web && pnpm dev

# 5. Agent
cd apps/agent && ./.venv/Scripts/python.exe -m uvicorn app.main:app --port 8001
```

### 一键健康检查

```bash
node scripts/dev-health.mjs          # 检查一次
node scripts/dev-health.mjs --watch  # 每 30 秒守护
```

它会：同步 WSL IP 到 `.env` → 启动停止的容器 → 等待数据库健康。

### 已知环境特性

| 现象 | 原因 | 应对 |
|---|---|---|
| 数据库偶发 P1001 | WSL2 空闲回收虚拟机 | `PrismaService.withRetry` 自动重连重试 |
| WSL IP 变化 | 虚拟机重启 | `scripts/sync-wsl-ip.mjs` |
| localhost 端口转发丢包约 50% | WSL2 已知问题 | 直连 WSL IP（脚本自动处理） |
| RAGFlow 镜像拉不到 | 加速源不含 infiniflow | 已改为 pgvector 自建检索 |

---

## 二、上线腾讯云

### 2.1 服务器规格

| 用途 | 配置 | 说明 |
|---|---|---|
| 应用服务器 | 4 核 8G | web + api + agent + docker |
| 数据库 | 可选腾讯云 PostgreSQL 16 | 或同机 Docker |
| 对象存储 | COS | 替换本地 `.data/` |
| 带宽 | 5 Mbps 起 | SSE 长连接需要稳定 |

### 2.2 部署步骤

```bash
# 1. 系统准备
apt update && apt install -y docker.io docker-compose-v2 nginx git

# 2. 拉取代码
git clone https://github.com/zglstudylinux/Embedded_Project_Agent.git
cd Embedded_Project_Agent

# 3. 配置环境（务必重新生成所有密钥）
cp .env.example .env
node -e "const c=require('crypto');console.log('MASTER_KEY='+c.randomBytes(32).toString('base64'))"
node -e "const c=require('crypto');console.log('JWT_ACCESS_SECRET='+c.randomBytes(32).toString('hex'))"
node -e "const c=require('crypto');console.log('AGENT_JWT_SECRET='+c.randomBytes(32).toString('hex'))"
node -e "const c=require('crypto');console.log('INTERNAL_API_KEY='+c.randomBytes(24).toString('hex'))"

# 4. 启动数据库
docker compose -f docker/docker-compose.yml up -d

# 5. 构建
pnpm install
pnpm --filter @ep/contracts build
pnpm --filter @ep/api build
pnpm --filter @ep/web build

# 6. 迁移与种子
cd apps/api
pnpm prisma migrate deploy
pnpm prisma:seed
```

### 2.3 进程管理

```ini
; /etc/systemd/system/ep-api.service
[Unit]
Description=Embedded Platform API
After=network.target docker.service

[Service]
Type=simple
WorkingDirectory=/opt/Embedded_Project_Agent/apps/api
ExecStart=/usr/bin/node dist/main.js
Restart=always
RestartSec=5
EnvironmentFile=/opt/Embedded_Project_Agent/apps/api/.env

[Install]
WantedBy=multi-user.target
```

```ini
; /etc/systemd/system/ep-web.service
[Unit]
Description=Embedded Platform Web
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/Embedded_Project_Agent/apps/web
ExecStart=/usr/bin/pnpm start
Restart=always
RestartSec=5
Environment="API_ORIGIN=http://127.0.0.1:8000"
Environment="AGENT_ORIGIN=http://127.0.0.1:8001"

[Install]
WantedBy=multi-user.target
```

```ini
; /etc/systemd/system/ep-agent.service
[Unit]
Description=Embedded Platform Agent
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/Embedded_Project_Agent/apps/agent
ExecStart=/opt/Embedded_Project_Agent/apps/agent/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8001
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### 2.4 Nginx 配置（SSE 关键）

```nginx
server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    client_max_body_size 200m;

    # 前端
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # API
    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Agent SSE —— 必须关闭缓冲
    location /agent/ {
        proxy_pass http://127.0.0.1:8001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;

        # SSE 核心设置
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
        chunked_transfer_encoding on;
        add_header X-Accel-Buffering no;
    }
}
```

### 2.5 上线检查清单

- [ ] **密钥全部重新生成**（不要复用开发环境的）
- [ ] `NODE_ENV=production`
- [ ] `SMS_PROVIDER=tencent` 并配置腾讯云短信参数
- [ ] `CORS_ORIGINS` 改为正式域名
- [ ] `NEXT_PUBLIC_SITE_URL` 改为正式域名
- [ ] 数据库定期备份（`pg_dump` cron）
- [ ] 封面目录 `.data/covers` 纳入备份或迁到 COS
- [ ] ICP 备案完成
- [ ] 生成式 AI 服务备案（如对外提供 AI 生成内容）
- [ ] 内容安全审核接入（腾讯云内容安全）
- [ ] 隐私政策与服务条款页面
- [ ] 用户注销与数据导出接口
- [ ] HTTPS 证书自动续期（certbot）
- [ ] 日志轮转（logrotate）
- [ ] 监控告警（CPU/内存/磁盘/5xx 率）

---

## 三、数据迁移

### 本地 → 服务器

```bash
# 本地导出
docker exec ep-postgres pg_dump -U ep -d embedded_platform -Fc > backup.dump

# 服务器导入
docker exec -i ep-postgres pg_restore -U ep -d embedded_platform < backup.dump
```

向量数据（`document_chunks.embedding`）会一并迁移，无需重建索引。

### 存储迁移

封面与上传文件目前存本地 `.data/`。上线时建议：

```bash
# 打包
tar -czf data-backup.tar.gz apps/api/.data

# 上传
scp data-backup.tar.gz user@server:/opt/Embedded_Project_Agent/apps/api/
```

后续接 COS 需要实现 `StorageService` 抽象（当前 `storageKey` 字段已预留）。

---

## 四、监控与运维

### 健康检查端点

| 端点 | 用途 |
|---|---|
| `GET /api/health` | 数据库连通性 |
| `GET /agent/health` | Agent 服务 |
| `GET /api/admin/knowledge/health` | 知识库（文档数/切块数/embedding 提供方） |

### 日志位置

| 服务 | 本地 | 服务器 |
|---|---|---|
| API | `/tmp/api*.log` | `journalctl -u ep-api` |
| Agent | `/tmp/agent*.log` | `journalctl -u ep-agent` |
| Web | `/tmp/web*.log` | `journalctl -u ep-web` |
| Nginx | — | `/var/log/nginx/` |

### 常见故障

| 症状 | 排查 |
|---|---|
| 登录 500 | `curl /api/health` 看数据库；检查 `DATABASE_URL` |
| SSE 不流式 | Nginx `proxy_buffering off` |
| Agent 400 未找到凭证 | 用户是否在设置页填了 Key |
| 检索无结果 | `GET /api/admin/knowledge/health` 看切块数 |
| 封面不生成 | `apps/api/assets/fonts/NotoSansSC-Regular.ttf` 是否存在 |
