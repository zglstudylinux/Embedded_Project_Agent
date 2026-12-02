#!/usr/bin/env node
/**
 * 同步 WSL IP 到各 .env 文件。
 *
 * 背景：WSL2 每次重启后虚拟网卡 IP 会变化，
 * 而 Windows 侧的 localhost 端口转发在 WSL 上不稳定（约 50% 丢包）。
 * 直连 WSL IP 是稳定方案，但需要 IP 变化时同步配置。
 *
 * 用法：node scripts/sync-wsl-ip.mjs
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DISTRO = process.env.WSL_DISTRO ?? 'Ubuntu-24.04';

function getWslIp() {
  try {
    const output = execSync(`wsl -d ${DISTRO} -u root --exec hostname -I`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const ip = output.trim().split(/\s+/)[0];
    if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
      throw new Error(`解析失败：${output.trim()}`);
    }
    return ip;
  } catch (error) {
    console.error('❌ 无法获取 WSL IP：', error instanceof Error ? error.message : error);
    console.error('   请确认 Ubuntu 已启动：wsl -d ' + DISTRO);
    process.exit(1);
  }
}

function updateEnvFile(filePath, ip) {
  if (!existsSync(filePath)) return false;

  const original = readFileSync(filePath, 'utf8');
  // 替换所有 host:5432 与 host:6379 中的 host
  const updated = original
    .replace(/@[\d.]+:5432/g, `@${ip}:5432`)
    .replace(/\/\/[\d.]+:6379/g, `//${ip}:6379`);

  if (updated === original) return false;

  writeFileSync(filePath, updated, 'utf8');
  return true;
}

const ip = getWslIp();
console.log(`WSL IP: ${ip}`);

const files = [
  join(ROOT, '.env'),
  join(ROOT, 'apps', 'api', '.env'),
  join(ROOT, 'apps', 'agent', '.env'),
];

let changed = 0;
for (const file of files) {
  const rel = file.replace(ROOT, '.').replace(/\\/g, '/');
  if (!existsSync(file)) {
    console.log(`  跳过（不存在）：${rel}`);
    continue;
  }
  const updated = updateEnvFile(file, ip);
  console.log(`  ${updated ? '✅ 已更新' : '— 无变化'}：${rel}`);
  if (updated) changed += 1;
}

console.log(changed > 0 ? `\n完成，${changed} 个文件已更新` : '\n全部已是最新');

// 输出可直接复制的连接串
console.log(`\nDATABASE_URL="postgresql://ep:ep_dev_password@${ip}:5432/embedded_platform?schema=public"`);
console.log(`REDIS_URL="redis://${ip}:6379"`);
