# WSL2 + 原生 Docker Engine 环境说明

本机不再使用 Docker Desktop，改为 WSL2 Ubuntu 内直接安装 Docker Engine。
这样代理、镜像加速和网络行为都更接近线上 Linux 服务器。

## 一、安装 Ubuntu

```powershell
wsl --install -d Ubuntu-24.04 --no-launch
wsl -d Ubuntu-24.04
```

首次进入会要求设置用户名与密码。

## 二、Ubuntu 内安装 Docker Engine

```bash
# 1. 基础依赖
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git

# 2. 添加官方 GPG key
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

# 3. 添加软件源
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# 4. 安装
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 5. 免 sudo
sudo usermod -aG docker $USER
newgrp docker

# 6. 验证
docker run --rm hello-world
docker compose version
```

如果 download.docker.com 访问慢，替换为清华镜像：

```bash
# 把上面的 download.docker.com 换成 mirrors.tuna.tsinghua.edu.cn/docker-ce
```

## 三、配置镜像加速与代理

```bash
sudo mkdir -p /etc/docker
sudo tee /etc/docker/daemon.json > /dev/null <<'EOF'
{
  "registry-mirrors": [
    "https://docker.1ms.run",
    "https://docker.xuanyuan.me",
    "https://hub.rat.dev"
  ],
  "log-driver": "json-file",
  "log-opts": { "max-size": "20m", "max-file": "3" }
}
EOF

sudo systemctl restart docker
docker info | grep -A5 "Registry Mirrors"
```

WSL 内的 systemd 需要开启（较新版本默认开启）：

```bash
# /etc/wsl.conf
sudo tee /etc/wsl.conf > /dev/null <<'EOF'
[boot]
systemd=true
[interop]
appendWindowsPath=false
EOF

# 在 Windows PowerShell 中重启
wsl --shutdown
```

## 四、项目启动

WSL 内的 Docker 端口会映射到 Windows localhost，所以浏览器仍访问 `127.0.0.1:3000`。

```bash
# 建议把项目放在 WSL 文件系统内，IO 性能远高于 /mnt/d
cp -r /mnt/d/Code/AI/Embedded_Project_Agent ~/embedded-platform
cd ~/embedded-platform

# 启动基础设施
docker compose -f docker/docker-compose.yml up -d

# 验证
docker compose -f docker/docker-compose.yml ps
```

## 五、性能注意

| 位置 | 性能 | 建议 |
|---|---|---|
| WSL 内 `~/` | 快 | ✅ 项目代码放这里 |
| `/mnt/d/` | 慢（跨文件系统） | ❌ 不要在这里跑 `pnpm install` |

Node 与 pnpm 仍在 Windows 侧运行即可（它们通过 `127.0.0.1` 访问 WSL 容器端口），
只有 Docker 相关操作需要在 WSL 内执行。

## 六、常见问题

**端口冲突**：Windows 侧的 Docker Desktop 残留可能占用 5432/6379/9000，先确认已卸载。

**WSL 内存占用过高**：在 `%USERPROFILE%\.wslconfig` 限制：

```ini
[wsl2]
memory=12GB
processors=6
swap=4GB
```

**容器内访问宿主机**：WSL 内用 `host.docker.internal` 或 WSL 的 eth0 IP。
