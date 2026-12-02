"""知识库检索：通过 NestJS 内部接口调用本地 pgvector 检索。

架构说明：
- 检索逻辑在 NestJS（apps/api），Agent 通过 HTTP 调用
- 这样只有一处实现，避免 Python/TS 双份逻辑漂移
- 未来若切回 RAGFlow，只改 NestJS 侧，Agent 不用动
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)


@dataclass(slots=True)
class RetrievalHit:
    """单条检索命中。"""

    doc_name: str
    content: str
    score: float
    page: int | None = None
    file_path: str | None = None
    start_line: int | None = None

    def to_citation(self) -> dict:
        citation: dict = {
            "doc": self.doc_name,
            "page": self.page,
            "snippet": self.content[:400],
            "score": round(self.score, 4),
        }
        if self.file_path:
            citation["file"] = self.file_path
        if self.start_line:
            citation["line"] = self.start_line
        return citation


class KnowledgeRetriever:
    """调用 NestJS 的检索接口。"""

    def __init__(self) -> None:
        self._settings = get_settings()

    async def retrieve(
        self,
        question: str,
        dataset_ids: list[str] | None = None,
        top_k: int = 6,
    ) -> list[RetrievalHit]:
        """检索知识库。

        dataset_ids 在本地实现里对应 knowledge_base_id 列表；
        为空时检索全部知识库。
        """
        url = f"{self._settings.api_base_url}/api/internal/knowledge/search"

        payload: dict = {"query": question, "topK": top_k}
        if dataset_ids:
            payload["knowledgeBaseIds"] = dataset_ids

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    url,
                    json=payload,
                    headers={"x-internal-key": self._settings.internal_api_key},
                )

            if response.status_code not in (200, 201):
                logger.warning(
                    "检索失败 %s: %s", response.status_code, response.text[:200]
                )
                return []

            data = response.json()
        except Exception as exc:  # noqa: BLE001
            logger.warning("检索请求异常: %s", exc)
            return []

        hits: list[RetrievalHit] = []
        for item in data or []:
            hits.append(
                RetrievalHit(
                    doc_name=item.get("documentTitle") or "未知文档",
                    content=item.get("content") or "",
                    score=float(item.get("score") or 0),
                    page=item.get("page"),
                    file_path=item.get("filePath"),
                    start_line=item.get("startLine"),
                )
            )

        return hits

    async def health(self) -> dict:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                response = await client.get(
                    f"{self._settings.api_base_url}/api/health",
                )
            return {"ok": response.status_code == 200}
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "message": str(exc)}


knowledge_retriever = KnowledgeRetriever()
