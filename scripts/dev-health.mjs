#!/usr/bin/env node
/**
 * 开发环境健康检查与自愈。
 *
 * 解决的问题：WSL2 在空闲时会被 Windows 回收，Docker 服务随之重启，
 * 数据库/Redis 容器会有短暂的连接中断。这个脚本检测并自动恢复，
 * 并在 WSL IP 变化时同步 .env。
 *
 * 用法：
 *   node scripts/dev-health.mjs          # 检查并修复
 *   node scripts/dev-health.mjs --watch  # 持续守护（每 30 秒）
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DISTRO = process.env.WSL_DISTRO ?? 'Ubuntu-24.04';
const CONTAINERS = ['ep-postgres', 'ep-redis'];

function wsl(args, options = {}) {
  return execFileSync('wsl', ['-d', DISTRO, '-u', 'root', '--exec', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    ...options,
  }).trim();
}

function getWslIp() {
  try {
    const output = wsl(['hostname', '-I']);
    return output.split(/\s+/)[0] ?? null;
  } catch {
    return null;
  }
}

function syncEnv(ip) {
  const files = [join(ROOT, '.env'), join(ROOT, 'apps', 'api', '.env')];
  const changed = [];

  for (const file of files) {
    if (!existsSync(file)) continue;

    const original = readFileSync(file, 'utf8');
    const updated = original
      .replace(/@[\d.]+:5432/g, `@${ip}:5432`)
      .replace(/\/\/[\d.]+:6379/g, `//${ip}:6379`);

    if (updated !== original) {
      writeFileSync(file, updated, 'utf8');
      changed.push(file.replace(ROOT, '.').replace(/\\/g, '/'));
    }
  }

  return changed;
}

function ensureContainers() {
  const actions = [];

  try {
    const running = wsl(['docker', 'ps', '--format', '{{.Names}}']);
    const runningSet = new Set(running.split('\n').filter(Boolean));

    const missing = CONTAINERS.filter((name) => !runningSet.has(name));

    if (missing.length > 0) {
      wsl(['docker', 'start', ...missing]);
      actions.push(`启动容器：${missing.join(', ')}`);
    }
  } catch (error) {
    actions.push(`容器操作失败：${error instanceof Error ? error.message.split('\n')[0] : error}`);
  }

  return actions;
}

function waitHealthy(timeoutMs = 40_000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const status = wsl([
        'docker',
        'inspect',
        '--format',
        '{{.State.Health.Status}}',
        'ep-postgres',
      ]);

      if (status === 'healthy') return true;
    } catch {
      // 继续等待
    }

    // 同步等待（脚本本身是独立进程，可阻塞）
    const until = Date.now() + 1500;
    while (Date.now() < until) {
      /* busy wait 1.5s */
    }
  }

  return false;
}

function checkOnce({ verbose = true } = {}) {
  const ip = getWslIp();
  if (!ip) {
    console.error('✗ 无法获取 WSL IP，Ubuntu 可能未启动');
    return false;
  }

  const envChanges = syncEnv(ip);
  const containerActions = ensureContainers();
  const healthy = waitHealthy();

  if (verbose) {
    const parts = [`WSL IP ${ip}`];
    if (envChanges.length > 0) parts.push(`同步 ${envChanges.length} 个 .env`);
    if (containerActions.length > 0) parts.push(containerActions.join('；'));
    parts.push(healthy ? '✅ 数据库健康' : '✗ 数据库未就绪');

    const line = parts.join(' · ');
    console.log(verbose ? `[${new Date().toLocaleTimeString('zh-CN')}] ${line}` : line);
  }

  return healthy;
}

const watch = process.argv.includes('--watch');

if (watch) {
  console.log('守护模式启动，每 30 秒检查一次（Ctrl+C 退出）');
  checkOnce();
  setInterval(() => {
    checkOnce({ verbose: false });
  }, 30_000);
} else {
  const ok = checkOnce();
  process.exit(ok ? 0 : 1);
}
