"""工具定义：统一注册为 OpenAI function calling 格式。"""

from __future__ import annotations

import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from app.rag.retriever import ragflow_retriever
from app.workspace import Workspace

ToolHandler = Callable[..., Awaitable[Any]]


@dataclass(slots=True)
class Tool:
    name: str
    description: str
    parameters: dict[str, Any]
    handler: ToolHandler

    def to_openai_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.parameters,
            },
        }


class ToolRegistry:
    """按会话绑定工作区，工具实例随会话创建。"""

    def __init__(self, workspace: Workspace, dataset_ids: list[str] | None = None) -> None:
        self._workspace = workspace
        self._dataset_ids = dataset_ids or []
        self._tools: dict[str, Tool] = {}
        self._register_builtin()

    def _register_builtin(self) -> None:
        self._register(
            Tool(
                name="search_knowledge",
                description=(
                    "检索开发板知识库（原理图、芯片手册、项目源码）。"
                    "回答引脚定义、电气参数、寄存器、既有实现前必须先调用。"
                ),
                parameters={
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "检索问题，尽量具体"},
                        "top_k": {
                            "type": "integer",
                            "description": "返回条数，默认 6",
                            "default": 6,
                        },
                    },
                    "required": ["query"],
                },
                handler=self._search_knowledge,
            )
        )
        self._register(
            Tool(
                name="write_file",
                description="将文件写入工程工作区（会覆盖同名文件）。",
                parameters={
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "相对于工程根目录的路径"},
                        "content": {"type": "string", "description": "完整文件内容"},
                    },
                    "required": ["path", "content"],
                },
                handler=self._write_file,
            )
        )
        self._register(
            Tool(
                name="read_file",
                description="读取工程工作区中的文件内容。",
                parameters={
                    "type": "object",
                    "properties": {"path": {"type": "string"}},
                    "required": ["path"],
                },
                handler=self._read_file,
            )
        )
        self._register(
            Tool(
                name="list_files",
                description="列出工程工作区当前所有文件。",
                parameters={"type": "object", "properties": {}},
                handler=self._list_files,
            )
        )
        self._register(
            Tool(
                name="update_todos",
                description="更新任务清单，用于向用户展示进度。",
                parameters={
                    "type": "object",
                    "properties": {
                        "items": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "id": {"type": "string"},
                                    "content": {"type": "string"},
                                    "status": {
                                        "type": "string",
                                        "enum": ["pending", "in_progress", "completed"],
                                    },
                                    "priority": {
                                        "type": "string",
                                        "enum": ["high", "medium", "low"],
                                    },
                                },
                                "required": ["id", "content", "status"],
                            },
                        }
                    },
                    "required": ["items"],
                },
                handler=self._update_todos,
            )
        )

    def _register(self, tool: Tool) -> None:
        self._tools[tool.name] = tool

    def schemas(self) -> list[dict[str, Any]]:
        return [tool.to_openai_schema() for tool in self._tools.values()]

    async def execute(self, name: str, arguments: str) -> str:
        tool = self._tools.get(name)
        if tool is None:
            return json.dumps({"error": f"未知工具：{name}"}, ensure_ascii=False)

        try:
            args = json.loads(arguments) if arguments else {}
            result = await tool.handler(**args)
            return json.dumps(result, ensure_ascii=False)
        except TypeError as exc:
            return json.dumps({"error": f"参数错误：{exc}"}, ensure_ascii=False)
        except Exception as exc:  # noqa: BLE001 - 工具异常需回传给模型
            return json.dumps({"error": str(exc)}, ensure_ascii=False)

    # ---------------- 工具实现 ----------------

    async def _search_knowledge(self, query: str, top_k: int = 6) -> dict[str, Any]:
        chunks = await ragflow_retriever.retrieve(query, self._dataset_ids, top_k)
        return {
            "count": len(chunks),
            "results": [ragflow_retriever.to_citation(chunk) for chunk in chunks],
        }

    async def _write_file(self, path: str, content: str) -> dict[str, Any]:
        entry = self._workspace.write(path, content)
        return {"ok": True, "path": entry.path, "size": entry.size}

    async def _read_file(self, path: str) -> dict[str, Any]:
        try:
            content = self._workspace.read(path)
            return {"ok": True, "path": path, "content": content}
        except FileNotFoundError:
            return {"ok": False, "error": f"文件不存在：{path}"}

    async def _list_files(self) -> dict[str, Any]:
        entries = self._workspace.list()
        return {"count": len(entries), "files": [{"path": e.path, "size": e.size} for e in entries]}

    async def _update_todos(self, items: list[dict[str, Any]]) -> dict[str, Any]:
        return {"ok": True, "items": items}
