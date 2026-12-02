"""检索模块测试：RRF 融合、代码位置提取、引用格式化。"""

from __future__ import annotations

import pytest

from app.rag.retriever import (
    RetrievalHit,
    _extract_code_location,
    _parse_source_position,
    _rrf_fuse,
)


def test_extract_code_location_from_chunk_header() -> None:
    content = "### 文件: main/st7789.c（第 42-78 行）\n\n```c\nvoid st7789_init(void)\n```"
    path, line = _extract_code_location(content)
    assert path == "main/st7789.c"
    assert line == 42


def test_extract_code_location_returns_none_for_pdf_chunk() -> None:
    content = "GPIO6 可用作 SPI2 的 SCLK，最大时钟频率 80MHz。"
    path, line = _extract_code_location(content)
    assert path is None
    assert line is None


def test_parse_source_position_extracts_page() -> None:
    page, _, _ = _parse_source_position([[12, 11, 11, 11, 11]])
    assert page == 12


def test_parse_source_position_handles_empty() -> None:
    page, _, _ = _parse_source_position([])
    assert page is None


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


def test_rrf_fuse_merges_and_ranks() -> None:
    """两个数据集返回重叠结果时，共同命中的应排更前。"""
    common = RetrievalHit(doc_name="doc.pdf", content="共享内容", score=0.9, page=5)
    only_a = RetrievalHit(doc_name="a.pdf", content="A 独有", score=0.95, page=1)
    only_b = RetrievalHit(doc_name="b.pdf", content="B 独有", score=0.92, page=2)

    fused = _rrf_fuse([[common, only_a], [common, only_b]], top_k=3)

    assert len(fused) == 3
    # 两条结果中共同出现的共享内容排名第一
    assert fused[0].content == "共享内容"
    # 分数收敛到 0-1
    assert all(0 <= hit.score <= 1 for hit in fused)


def test_rrf_fuse_handles_single_list() -> None:
    hits = [
        RetrievalHit(doc_name="x.pdf", content=f"内容{i}", score=1.0 - i * 0.1, page=i + 1)
        for i in range(3)
    ]
    fused = _rrf_fuse([hits], top_k=2)
    assert len(fused) == 2
    assert fused[0].content == "内容0"


@pytest.mark.asyncio
async def test_retrieve_returns_empty_without_datasets() -> None:
    from app.rag.retriever import knowledge_retriever

    result = await knowledge_retriever.retrieve("GPIO6 是什么功能", [])
    assert result == []
