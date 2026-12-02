#!/bin/bash
set -e

echo "=== 1. 备份并配置清华 APT 源 ==="
cp /etc/apt/sources.list /etc/apt/sources.list.bak 2>/dev/null || true

# Ubuntu 24.04 使用 deb822 格式
if [ -f /etc/apt/sources.list.d/ubuntu.sources ]; then
  cp /etc/apt/sources.list.d/ubuntu.sources /etc/apt/sources.list.d/ubuntu.sources.bak
  cat > /etc/apt/sources.list.d/ubuntu.sources <<'EOF'
Types: deb
URIs: https://mirrors.tuna.tsinghua.edu.cn/ubuntu
Suites: noble noble-updates noble-backports
Components: main restricted universe multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: https://mirrors.tuna.tsinghua.edu.cn/ubuntu
Suites: noble-security
Components: main restricted universe multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
EOF
fi

echo "=== 2. 更新索引 ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq

echo "=== 3. 安装基础工具 ==="
apt-get install -y -qq ca-certificates curl gnupg git jq lsb-release

echo "=== 4. 添加 Docker 官方 GPG key（清华镜像）==="
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://mirrors.tuna.tsinghua.edu.cn/docker-ce/linux/ubuntu/gpg | \
  gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg

echo "=== 5. 添加 Docker 软件源（清华镜像）==="
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://mirrors.tuna.tsinghua.edu.cn/docker-ce/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  > /etc/apt/sources.list.d/docker.list

apt-get update -qq

echo "=== 6. 安装 Docker Engine ==="
apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

echo "=== 7. 验证 ==="
docker --version
docker compose version
