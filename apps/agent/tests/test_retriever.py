"""检索模块测试：引用格式化、健康检查降级。"""

from __future__ import annotations

import pytest

from app.rag.retriever import RetrievalHit, knowledge_retriever


def test_citation_prefers_file_over_page() -> None:
    hit = RetrievalHit(
        doc_name="esp32-demo.md",
        content="### 文件: main/main.c（第 10-30 行）\n\n```c\nint x;\n```",
        score=0.85,
        page=None,
        file_path="main/main.c",
        start_line=10,
    )
    citation = hit.to_citation()
    assert citation["file"] == "main/main.c"
    assert citation["line"] == 10
    assert citation["page"] is None
    assert citation["score"] == 0.85


def test_citation_includes_page_for_pdf() -> None:
    hit = RetrievalHit(
        doc_name="ESP32-C3 TRM.pdf",
        content="GPIO6 可用作 FSPICLK",
        score=0.72,
        page=12,
    )
    citation = hit.to_citation()
    assert citation["page"] == 12
    assert citation["doc"] == "ESP32-C3 TRM.pdf"
    assert "file" not in citation


def test_citation_truncates_snippet() -> None:
    hit = RetrievalHit(doc_name="a.md", content="x" * 1000, score=0.5)
    assert len(hit.to_citation()["snippet"]) == 400


@pytest.mark.asyncio
async def test_retrieve_returns_empty_on_network_failure() -> None:
    """后端不可达时应降级为空列表，不抛异常（避免阻塞对话）。"""
    import app.rag.retriever as module

    original = module.get_settings
    try:
        class BrokenSettings:
            api_base_url = "http://127.0.0.1:1"  # 无服务
            internal_api_key = "x"

        module.get_settings = lambda: BrokenSettings()  # type: ignore[assignment]
        retriever = module.KnowledgeRetriever()
        result = await retriever.retrieve("任意问题", None, 3)
        assert result == []
    finally:
        module.get_settings = original
