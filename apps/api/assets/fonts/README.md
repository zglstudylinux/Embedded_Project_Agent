# 字体文件说明

封面生成依赖中文字体。请下载 Noto Sans SC 到本目录：

```
assets/fonts/NotoSansSC-Regular.ttf
```

## 下载方式

**方式一：从本仓库分发**（如有）

**方式二：官方下载**

```bash
curl -L -o assets/fonts/NotoSansSC-Regular.ttf \
  https://github.com/googlefonts/noto-cjk/raw/main/Sans/SubsetOTF/SC/NotoSansSC-Regular.otf
```

或访问 https://github.com/googlefonts/noto-cjk 选择 `Sans/SubsetOTF/SC/NotoSansSC-Regular.otf`。

**方式三：Windows 系统字体**

复制 `C:\Windows\Fonts\msyh.ttc` 重命名为 `NotoSansSC-Regular.ttf`（仅本地开发可用，
.ttc 格式 satori 支持有限，建议用方式二）。

## 可选：粗体

再下载一份 `NotoSansSC-Bold.ttf` 可获得更明显的标题字重对比。
未提供时标题与正文同字重，视觉上仍然可用。

## 缺失时行为

字体缺失不会导致崩溃：

- 封面生成返回 `null`
- 内容上传仍成功，`coverUrl` 为空
- 前台使用渐变占位卡片

## 许可

Noto Sans SC 采用 SIL Open Font License 1.1，可自由用于商业项目。
