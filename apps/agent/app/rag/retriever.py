"""RAGFlow 检索封装（Agent 侧，只读）。"""

from __future__ import annotations

import httpx

from app.config import get_settings


class RagflowRetriever:
    def __init__(self) -> None:
        self._settings = get_settings()

    async def retrieve(
        self,
        question: str,
        dataset_ids: list[str],
        top_k: int = 6,
    ) -> list[dict]:
        if not dataset_ids:
            return []

        url = f"{self._settings.ragflow_base_url}/api/v1/retrieval"
        payload = {
            "question": question,
            "dataset_ids": dataset_ids,
            "page": 1,
            "page_size": top_k,
            "similarity_threshold": 0.2,
            "keywords_similarity_weight": 0.7,
            "highlight": False,
        }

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
            return []

        data = response.json()
        chunks = (data.get("data") or {}).get("chunks") or []
        return list(chunks)

    @staticmethod
    def to_citation(chunk: dict) -> dict:
        """RAGFlow positions[0] 首元素即页码。"""
        positions = chunk.get("positions") or []
        page: int | None = None
        if positions and isinstance(positions[0], list) and positions[0]:
            first = positions[0][0]
            if isinstance(first, int) and first > 0:
                page = first

        content = chunk.get("content") or ""
        return {
            "doc": chunk.get("document_keyword") or chunk.get("document_id") or "未知文档",
            "page": page,
            "snippet": content[:400],
            "score": float(chunk.get("similarity") or 0),
        }


ragflow_retriever = RagflowRetriever()
