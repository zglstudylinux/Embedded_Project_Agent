"""SSE 事件协议 —— 与 packages/contracts/src/sse.ts 严格一致。

任何字段变更必须同步 TypeScript 侧，否则前端会丢弃事件。
"""

from __future__ import annotations

from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, Field


class RunStatus(StrEnum):
    COMPLETED = "completed"
    ABORTED = "aborted"
    ERROR = "error"


class AgentMode(StrEnum):
    ENGINEERING = "engineering"
    TEACHING = "teaching"


class TodoStatus(StrEnum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"


class TodoItem(BaseModel):
    id: str
    content: str
    status: TodoStatus = TodoStatus.PENDING
    priority: Literal["high", "medium", "low"] = "medium"


class Citation(BaseModel):
    doc: str
    page: int | None = None
    snippet: str = ""
    score: float | None = None
    file: str | None = None
    line: int | None = None


class RunStartEvent(BaseModel):
    type: Literal["run.start"] = "run.start"
    runId: str


class MessageDeltaEvent(BaseModel):
    type: Literal["message.delta"] = "message.delta"
    delta: str


class ReasoningDeltaEvent(BaseModel):
    type: Literal["reasoning.delta"] = "reasoning.delta"
    delta: str


class ToolCallEvent(BaseModel):
    type: Literal["tool.call"] = "tool.call"
    id: str
    name: str
    payload: Any = None


class ToolResultEvent(BaseModel):
    type: Literal["tool.result"] = "tool.result"
    id: str
    name: str
    payload: Any = None
    durationMs: int | None = None


class ArtifactUpdateEvent(BaseModel):
    type: Literal["artifact.update"] = "artifact.update"
    path: str
    op: Literal["create", "update", "delete"]
    diff: str | None = None


class TodoUpdateEvent(BaseModel):
    type: Literal["todo.update"] = "todo.update"
    items: list[TodoItem] = Field(default_factory=list)


class CitationEvent(BaseModel):
    type: Literal["citation"] = "citation"
    items: list[Citation] = Field(default_factory=list)


class UsageEvent(BaseModel):
    type: Literal["usage"] = "usage"
    input: int = 0
    output: int = 0


class RunEndEvent(BaseModel):
    type: Literal["run.end"] = "run.end"
    status: RunStatus
    error: str | None = None


AgentEvent = (
    RunStartEvent
    | MessageDeltaEvent
    | ReasoningDeltaEvent
    | ToolCallEvent
    | ToolResultEvent
    | ArtifactUpdateEvent
    | TodoUpdateEvent
    | CitationEvent
    | UsageEvent
    | RunEndEvent
)


def sse_data(event: AgentEvent) -> str:
    """序列化为 SSE data 行（排除 None，保持与 Zod 默认值兼容）。"""
    return event.model_dump_json(exclude_none=True)
