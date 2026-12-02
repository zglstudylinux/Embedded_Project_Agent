"""HTTP 接口：SSE 对话入口 + 健康检查。"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field
from sse_starlette.sse import EventSourceResponse

from app.config import get_settings
from app.runner import AgentRunner, ChatMessage, RunContext
from app.security import AgentClaims, credential_resolver, verify_agent_token
from app.workspace import Workspace

router = APIRouter()


async def current_user(authorization: Annotated[str | None, Header()] = None) -> AgentClaims:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="缺少 agent token",
        )
    return verify_agent_token(authorization.removeprefix("Bearer ").strip())


class ChatRequest(BaseModel):
    conversation_id: str = Field(alias="conversationId")
    messages: list[dict[str, str]]
    mode: str = "engineering"
    model: str | None = None
    credential_id: str | None = Field(default=None, alias="credentialId")
    project_context: str | None = Field(default=None, alias="projectContext")
    dataset_ids: list[str] = Field(default_factory=list, alias="datasetIds")

    model_config = {"populate_by_name": True}


@router.post("/chat")
async def chat(
    body: ChatRequest,
    request: Request,
    user: Annotated[AgentClaims, Depends(current_user)],
):
    """SSE 流式对话。

    浏览器直连此端点（经 Next.js rewrite 代理），token 为 5 分钟短时 JWT。
    """
    credential = await credential_resolver.resolve(user.user_id, body.credential_id)

    ctx = RunContext(
        run_id=str(uuid.uuid4()),
        conversation_id=body.conversation_id,
        mode=body.mode,
        credential=credential,
        model=body.model,
        project_context=body.project_context,
        dataset_ids=body.dataset_ids,
    )
    runner = AgentRunner(ctx)
    messages = [
        ChatMessage(role=m.get("role", "user"), content=m.get("content", ""))
        for m in body.messages
        if m.get("content")
    ]

    async def event_stream():
        async for event in runner.run(messages):
            if await request.is_disconnected():
                break
            yield {"data": event.model_dump_json(exclude_none=True)}

    return EventSourceResponse(event_stream(), ping=15)


@router.get("/workspace/{conversation_id}")
async def list_workspace(
    conversation_id: str,
    user: Annotated[AgentClaims, Depends(current_user)],
):
    workspace = Workspace(conversation_id)
    return {"files": [{"path": e.path, "size": e.size} for e in workspace.list()]}


@router.get("/workspace/{conversation_id}/file")
async def read_workspace_file(
    conversation_id: str,
    path: str,
    user: Annotated[AgentClaims, Depends(current_user)],
):
    workspace = Workspace(conversation_id)
    try:
        return {"path": path, "content": workspace.read(path)}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="文件不存在") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/health")
async def health():
    settings = get_settings()
    return {
        "status": "ok",
        "service": settings.app_name,
        "ragflow": settings.ragflow_base_url,
    }
