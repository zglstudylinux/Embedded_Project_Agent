#!/usr/bin/env node
/**
 * 开发环境一键启动。
 *
 * 依次完成：
 *   1. 检查 WSL Ubuntu 与 Docker 是否就绪
 *   2. 同步 WSL IP 到 .env（WSL 重启后 IP 会变）
 *   3. 启动 Postgres / Redis 容器并等待健康
 *   4. 检查数据库连接
 *   5. 给出后续启动命令提示
 *
 * 用法：node scripts/dev-up.mjs
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DISTRO = process.env.WSL_DISTRO ?? 'Ubuntu-24.04';

const colors = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

function step(n, total, label) {
  console.log(`\n${colors.dim(`[${n}/${total}]`)} ${label}`);
}

function wsl(args) {
  return execFileSync('wsl', ['-d', DISTRO, '-u', 'root', '--exec', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function sleep(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // busy wait
  }
}

const TOTAL = 5;

// ---------- 1. 环境检查 ----------
step(1, TOTAL, '检查 WSL 与 Docker');

let wslOk = false;
try {
  const ip = wsl(['hostname', '-I']);
  wslOk = Boolean(ip);
  console.log(colors.green('  ✓'), `${DISTRO} 就绪 · IP ${ip.split(/\s+/)[0]}`);
} catch {
  console.log(colors.red('  ✗'), 'WSL Ubuntu 未就绪');
  console.log(colors.dim('    运行：wsl --install -d Ubuntu-24.04'));
  process.exit(1);
}

let dockerOk = false;
try {
  const version = wsl(['docker', '--version']);
  dockerOk = version.includes('Docker version');
  console.log(colors.green('  ✓'), version);
} catch {
  console.log(colors.yellow('  !'), 'Docker 未运行，尝试启动…');
  try {
    wsl(['systemctl', 'start', 'docker']);
    sleep(3000);
    dockerOk = wsl(['docker', '--version']).includes('Docker version');
    console.log(dockerOk ? colors.green('  ✓') : colors.red('  ✗'), 'Docker 状态');
  } catch {
    console.log(colors.red('  ✗'), 'Docker 启动失败');
    console.log(colors.dim('    在 WSL 内执行：sudo systemctl start docker'));
    process.exit(1);
  }
}

// ---------- 2. 同步 WSL IP ----------
step(2, TOTAL, '同步 WSL IP 到环境变量');

const ip = wsl(['hostname', '-I']).split(/\s+/)[0];
const envFiles = [join(ROOT, '.env'), join(ROOT, 'apps', 'api', '.env')];
let syncedCount = 0;

for (const file of envFiles) {
  if (!existsSync(file)) continue;

  const original = readFileSync(file, 'utf8');
  const updated = original
    .replace(/@[\d.]+:5432/g, `@${ip}:5432`)
    .replace(/\/\/[\d.]+:6379/g, `//${ip}:6379`);

  if (updated !== original) {
    writeFileSync(file, updated, 'utf8');
    syncedCount += 1;
  }
}

console.log(
  colors.green('  ✓'),
  syncedCount > 0 ? `已更新 ${syncedCount} 个文件` : 'IP 无变化',
  colors.dim(`(${ip})`),
);

// ---------- 3. 启动容器 ----------
step(3, TOTAL, '启动数据库容器');

const containers = ['ep-postgres', 'ep-redis'];
let running = [];

try {
  const output = wsl(['docker', 'ps', '--format', '{{.Names}}']);
  running = output.split('\n').filter(Boolean);
} catch {
  running = [];
}

const toStart = containers.filter((name) => !running.includes(name));

// 容器不存在则用 compose 创建
let needsCompose = false;
try {
  const all = wsl(['docker', 'ps', '-a', '--format', '{{.Names}}']);
  const allSet = new Set(all.split('\n').filter(Boolean));

  if (!containers.every((name) => allSet.has(name))) {
    needsCompose = true;
  }
} catch {
  needsCompose = true;
}

if (needsCompose) {
  console.log(colors.dim('  首次创建容器（compose up）…'));
  wsl([
    'docker',
    'compose',
    '-f',
    '/mnt/d/Code/AI/Embedded_Project_Agent/docker/docker-compose.yml',
    'up',
    '-d',
    'postgres',
    'redis',
  ]);
} else if (toStart.length > 0) {
  wsl(['docker', 'start', ...toStart]);
  console.log(colors.green('  ✓'), `已启动：${toStart.join(', ')}`);
} else {
  console.log(colors.green('  ✓'), '容器已在运行');
}

// ---------- 4. 等待健康 ----------
step(4, TOTAL, '等待数据库健康检查');

let healthy = false;
for (let attempt = 1; attempt <= 30; attempt += 1) {
  try {
    const status = wsl([
      'docker',
      'inspect',
      '--format',
      '{{.State.Health.Status}}',
      'ep-postgres',
    ]);
    if (status === 'healthy') {
      healthy = true;
      break;
    }
  } catch {
    // 继续等待
  }
  sleep(2000);
}

if (healthy) {
  console.log(colors.green('  ✓'), 'Postgres 健康');
} else {
  console.log(colors.red('  ✗'), 'Postgres 未在 60 秒内就绪');
  console.log(colors.dim('    查看日志：wsl -d ' + DISTRO + ' -u root -- docker logs ep-postgres'));
}

// ---------- 5. 验证连接 ----------
step(5, TOTAL, '验证数据库连接');

try {
  const result = wsl([
    'docker',
    'exec',
    'ep-postgres',
    'pg_isready',
    '-U',
    'ep',
    '-d',
    'embedded_platform',
  ]);
  console.log(colors.green('  ✓'), result);
} catch {
  console.log(colors.yellow('  !'), 'pg_isready 检查失败，但容器可能仍在启动');
}

// ---------- 完成 ----------
console.log(`\n${colors.bold('基础设施就绪')}\n`);
console.log('接下来的启动命令（各开一个终端）：\n');
console.log(`  ${colors.dim('# 后端')}`);
console.log('  cd apps/api && node dist/main.js');
console.log('');
console.log(`  ${colors.dim('# 前端')}`);
console.log('  cd apps/web && pnpm dev');
console.log('');
console.log(`  ${colors.dim('# Agent')}`);
console.log('  cd apps/agent && ./.venv/Scripts/python.exe -m uvicorn app.main:app --port 8001');
console.log('');
console.log(colors.dim('  访问 http://127.0.0.1:3000'));
console.log(colors.dim('  管理员：13800000000 / admin12345'));
console.log('');
console.log(colors.dim('  若数据库再次断开，运行：node scripts/dev-health.mjs --watch'));
