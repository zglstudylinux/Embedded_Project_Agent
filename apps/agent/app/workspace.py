"""虚拟工作区：Agent 产物的文件系统抽象。

本地开发写磁盘；线上可替换为 MinIO 实现（同一接口）。
"""

from __future__ import annotations

import shutil
from dataclasses import dataclass
from pathlib import Path

from app.config import get_settings


@dataclass(slots=True)
class FileEntry:
    path: str
    size: int


class Workspace:
    """每个会话一个隔离目录，路径穿越在入口处拦截。"""

    def __init__(self, conversation_id: str) -> None:
        settings = get_settings()
        root = Path(settings.workspace_root).resolve()
        self._root = (root / conversation_id).resolve()
        self._root.mkdir(parents=True, exist_ok=True)
        self._max_files = settings.max_workspace_files

    @property
    def root(self) -> Path:
        return self._root

    def _safe_path(self, relative: str) -> Path:
        candidate = (self._root / relative).resolve()
        if not candidate.is_relative_to(self._root):
            raise ValueError(f"非法路径：{relative}")
        return candidate

    def write(self, relative: str, content: str) -> FileEntry:
        target = self._safe_path(relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        return FileEntry(path=relative, size=len(content.encode("utf-8")))

    def read(self, relative: str) -> str:
        target = self._safe_path(relative)
        if not target.is_file():
            raise FileNotFoundError(relative)
        return target.read_text(encoding="utf-8")

    def delete(self, relative: str) -> None:
        target = self._safe_path(relative)
        if target.is_file():
            target.unlink()

    def list(self) -> list[FileEntry]:
        entries: list[FileEntry] = []
        for file in sorted(self._root.rglob("*")):
            if not file.is_file():
                continue
            if len(entries) >= self._max_files:
                break
            entries.append(
                FileEntry(
                    path=str(file.relative_to(self._root)).replace("\\", "/"),
                    size=file.stat().st_size,
                )
            )
        return entries

    def clear(self) -> None:
        shutil.rmtree(self._root, ignore_errors=True)
        self._root.mkdir(parents=True, exist_ok=True)

    def export_zip(self, destination: Path) -> Path:
        """打包为 zip，摊平顶层目录结构。"""
        return Path(shutil.make_archive(str(destination.with_suffix("")), "zip", self._root))
