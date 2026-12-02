"""知识库检索服务：封装 RAGFlow 检索 + 引用格式化。

设计要点：
1. 多数据集并行检索，RRF 融合（不同知识库的相似度不可直接比较）
2. 引用带页码/文件行号，前端可跳转
3. 检索失败降级为空结果，不阻塞对话
"""

from __future__ import annotations

import asyncio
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


_RRF_K = 60


def _rrf_fuse(result_lists: list[list[RetrievalHit]], top_k: int) -> list[RetrievalHit]:
    """Reciprocal Rank Fusion：融合多个数据集的检索结果。

    不同知识库的 similarity 尺度不同，直接排序会偏向某一边；
    RRF 只看排名，天然归一化。
    """
    scores: dict[str, float] = {}
    hits: dict[str, RetrievalHit] = {}

    for result_list in result_lists:
        for rank, hit in enumerate(result_list):
            key = f"{hit.doc_name}|{hit.file_path or ''}|{hit.page or ''}|{hit.content[:80]}"
            scores[key] = scores.get(key, 0.0) + 1.0 / (_RRF_K + rank + 1)
            hits.setdefault(key, hit)

    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    fused: list[RetrievalHit] = []
    for key, score in ranked[:top_k]:
        hit = hits[key]
        # 用 RRF 分数替换原始 similarity，保持 0-1 区间
        fused.append(
            RetrievalHit(
                doc_name=hit.doc_name,
                content=hit.content,
                score=min(score * 10, 1.0),
                page=hit.page,
                file_path=hit.file_path,
                start_line=hit.start_line,
            )
        )
    return fused


def _parse_source_position(positions: list) -> tuple[int | None, str | None, int | None]:
    """解析 RAGFlow 的 positions 字段。

    对 PDF：positions 形如 [[page, x0, x1, top, bottom], ...]
    对源码（我们注入的 Markdown）：
      content 里带 "### 文件: xxx.c（第 10-25 行）"，直接从文本提取更可靠。
    """
    page: int | None = None
    if positions and isinstance(positions[0], list) and positions[0]:
        first = positions[0][0]
        if isinstance(first, int) and first > 0:
            page = first
    return page, None, None


def _extract_code_location(content: str) -> tuple[str | None, int | None]:
    """从块头提取文件路径与起始行号。"""
    import re

    match = re.search(r"###\s*文件:\s*(\S+?)（第\s*(\d+)-(\d+)\s*行）", content)
    if match:
        return match.group(1), int(match.group(2))
    return None, None


class KnowledgeRetriever:
    """RAGFlow 检索封装（只读）。"""

    def __init__(self) -> None:
        self._settings = get_settings()

    async def _retrieve_single(
        self,
        question: str,
        dataset_id: str,
        top_k: int,
    ) -> list[RetrievalHit]:
        url = f"{self._settings.ragflow_base_url}/api/v1/retrieval"
        payload = {
            "question": question,
            "dataset_ids": [dataset_id],
            "page": 1,
            "page_size": top_k,
            "similarity_threshold": 0.18,
            "keywords_similarity_weight": 0.7,
            "highlight": False,
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    url,
                    json=payload,
                    headers={
                        "Authorization": f"Bearer {self._settings.ragflow_api_key}",
                        "Content-Type": "application/json",
                    },
                )
            if response.status_code != 200:
                logger.warning(
                    "RAGFlow 检索失败 %s: %s", response.status_code, response.text[:200]
                )
                return []
            data = response.json()
        except Exception as exc:  # noqa: BLE001
            logger.warning("RAGFlow 检索异常: %s", exc)
            return []

        chunks = (data.get("data") or {}).get("chunks") or []
        hits: list[RetrievalHit] = []

        for chunk in chunks:
            content = chunk.get("content") or ""
            page, _, _ = _parse_source_position(chunk.get("positions") or [])
            file_path, start_line = _extract_code_location(content)

            hits.append(
                RetrievalHit(
                    doc_name=chunk.get("document_keyword")
                    or chunk.get("document_name")
                    or "未知文档",
                    content=content,
                    score=float(chunk.get("similarity") or 0),
                    page=page if file_path is None else None,
                    file_path=file_path,
                    start_line=start_line,
                )
            )

        return hits

    async def retrieve(
        self,
        question: str,
        dataset_ids: list[str],
        top_k: int = 6,
    ) -> list[RetrievalHit]:
        """多数据集并行检索 + RRF 融合。"""
        if not dataset_ids:
            return []

        per_dataset = max(top_k, 4)
        tasks = [
            self._retrieve_single(question, dataset_id, per_dataset)
            for dataset_id in dataset_ids
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        result_lists: list[list[RetrievalHit]] = []
        for result in results:
            if isinstance(result, Exception):
                logger.warning("某个数据集检索失败：%s", result)
                continue
            result_lists.append(result)

        if not result_lists:
            return []

        if len(result_lists) == 1:
            return result_lists[0][:top_k]

        return _rrf_fuse(result_lists, top_k)

    async def health(self) -> dict:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                response = await client.get(
                    f"{self._settings.ragflow_base_url}/api/v1/datasets?page=1&page_size=1",
                    headers={"Authorization": f"Bearer {self._settings.ragflow_api_key}"},
                )
            return {"ok": response.status_code == 200, "status": response.status_code}
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "message": str(exc)}


knowledge_retriever = KnowledgeRetriever()
