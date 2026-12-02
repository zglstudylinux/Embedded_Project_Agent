"""Agent 主循环：流式调用模型 + 工具执行 + 事件输出。

不使用 LangGraph 的预构建图，而是手写一个精简循环——
嵌入式场景的流程是线性的（思考→调用工具→再思考→产出），
手写更可控，也便于精确控制 SSE 事件时序。
"""

from __future__ import annotations

import json
import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any

from app.prompts import build_system_prompt
from app.protocol import (
    ArtifactUpdateEvent,
    CitationEvent,
    MessageDeltaEvent,
    ReasoningDeltaEvent,
    RunEndEvent,
    RunStartEvent,
    RunStatus,
    ToolCallEvent,
    ToolResultEvent,
    TodoUpdateEvent,
    UsageEvent,
    AgentEvent,
)
from app.providers.registry import build_client, resolve_model, supports
from app.rag.retriever import knowledge_retriever
from app.security import ResolvedCredential
from app.tools.registry import ToolRegistry
from app.workspace import Workspace

MAX_TOOL_ROUNDS = 8


@dataclass(slots=True)
class ChatMessage:
    role: str
    content: str


@dataclass(slots=True)
class RunContext:
    run_id: str
    conversation_id: str
    mode: str
    credential: ResolvedCredential
    model: str | None = None
    project_context: str | None = None
    dataset_ids: list[str] = field(default_factory=list)
    temperature: float = 0.3


class AgentRunner:
    """执行一次 run，逐事件 yield。"""

    def __init__(self, ctx: RunContext) -> None:
        self._ctx = ctx
        self._workspace = Workspace(ctx.conversation_id)
        self._tools = ToolRegistry(self._workspace, ctx.dataset_ids)
        self._client = build_client(
            ctx.credential.provider,
            ctx.credential.base_url,
            ctx.credential.api_key,
        )
        self._model = resolve_model(ctx.credential.provider, ctx.model)
        self._total_input = 0
        self._total_output = 0

    async def run(self, messages: list[ChatMessage]) -> AsyncIterator[AgentEvent]:
        ctx = self._ctx
        yield RunStartEvent(runId=ctx.run_id)

        system_prompt = build_system_prompt(ctx.mode, ctx.project_context)
        payload: list[dict[str, Any]] = [
            {"role": "system", "content": system_prompt},
            *[{"role": m.role, "content": m.content} for m in messages],
        ]

        use_tools = supports(ctx.credential.provider, "tools")

        try:
            for _round in range(MAX_TOOL_ROUNDS):
                tool_calls: list[dict[str, Any]] = []
                assistant_text = ""

                stream = await self._client.chat.completions.create(
                    model=self._model,
                    messages=payload,  # type: ignore[arg-type]
                    temperature=ctx.temperature,
                    stream=True,
                    **({"tools": self._tools.schemas()} if use_tools else {}),
                )

                async for chunk in stream:
                    if not chunk.choices:
                        continue
                    delta = chunk.choices[0].delta

                    # 推理过程（DeepSeek-R1 / GLM-Zero 等）
                    reasoning = getattr(delta, "reasoning_content", None)
                    if reasoning:
                        yield ReasoningDeltaEvent(delta=reasoning)

                    if delta.content:
                        assistant_text += delta.content
                        yield MessageDeltaEvent(delta=delta.content)

                    if delta.tool_calls:
                        for tc in delta.tool_calls:
                            index = tc.index or 0
                            while len(tool_calls) <= index:
                                tool_calls.append(
                                    {"id": "", "name": "", "arguments": ""}
                                )
                            slot = tool_calls[index]
                            if tc.id:
                                slot["id"] = tc.id
                            if tc.function and tc.function.name:
                                slot["name"] = tc.function.name
                            if tc.function and tc.function.arguments:
                                slot["arguments"] += tc.function.arguments

                    if chunk.usage:
                        self._total_input += chunk.usage.prompt_tokens or 0
                        self._total_output += chunk.usage.completion_tokens or 0

                if not tool_calls:
                    break

                # 记录 assistant 的 tool_calls 轮次
                payload.append(
                    {
                        "role": "assistant",
                        "content": assistant_text or None,
                        "tool_calls": [
                            {
                                "id": tc["id"],
                                "type": "function",
                                "function": {
                                    "name": tc["name"],
                                    "arguments": tc["arguments"] or "{}",
                                },
                            }
                            for tc in tool_calls
                        ],
                    }
                )

                for tc in tool_calls:
                    call_id = tc["id"] or str(uuid.uuid4())
                    name = tc["name"]
                    args = tc["arguments"] or "{}"

                    yield ToolCallEvent(id=call_id, name=name, payload=_safe_json(args))

                    started = time.perf_counter()
                    result_raw = await self._tools.execute(name, args)
                    duration_ms = int((time.perf_counter() - started) * 1000)
                    result = _safe_json(result_raw)

                    yield ToolResultEvent(
                        id=call_id,
                        name=name,
                        payload=result,
                        durationMs=duration_ms,
                    )

                    # 文件写入 → 产物面板更新；检索 → 引用事件
                    if name == "write_file" and isinstance(result, dict) and result.get("ok"):
                        yield ArtifactUpdateEvent(path=str(result.get("path")), op="create")
                    elif name == "update_todos" and isinstance(result, dict):
                        yield TodoUpdateEvent(items=result.get("items", []))
                    elif name == "search_knowledge" and isinstance(result, dict):
                        items = result.get("results") or []
                        if items:
                            yield CitationEvent(items=items)

                    payload.append(
                        {
                            "role": "tool",
                            "tool_call_id": call_id,
                            "content": result_raw,
                        }
                    )

            yield UsageEvent(input=self._total_input, output=self._total_output)
            yield RunEndEvent(status=RunStatus.COMPLETED)

        except Exception as exc:  # noqa: BLE001 - 需把错误回传给前端
            yield RunEndEvent(status=RunStatus.ERROR, error=str(exc))


def _safe_json(raw: str) -> Any:
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return raw


async def quick_retrieve(question: str, dataset_ids: list[str]) -> list[dict]:
    """供路由阶段预取知识库上下文。"""
    chunks = await knowledge_retriever.retrieve(question, dataset_ids, top_k=4)
    return [knowledge_retriever.to_citation(chunk) for chunk in chunks]
