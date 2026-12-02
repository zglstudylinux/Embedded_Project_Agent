"""自检：导入链、路径安全、协议序列化。"""

from __future__ import annotations

import pytest

from app.protocol import (
    Citation,
    MessageDeltaEvent,
    RunStartEvent,
    TodoItem,
)
from app.workspace import Workspace


def test_run_start_serializes_with_type() -> None:
    payload = RunStartEvent(runId="abc").model_dump_json(exclude_none=True)
    assert '"type":"run.start"' in payload
    assert '"runId":"abc"' in payload


def test_message_delta_serializes() -> None:
    payload = MessageDeltaEvent(delta="你好").model_dump_json(exclude_none=True)
    assert '"delta":"你好"' in payload


def test_citation_allows_null_page() -> None:
    citation = Citation(doc="ESP32 TRM.pdf", page=None, snippet="GPIO6")
    assert citation.page is None


def test_todo_item_defaults() -> None:
    item = TodoItem(id="1", content="初始化 SPI")
    assert item.status == "pending"
    assert item.priority == "medium"


def test_workspace_blocks_path_traversal(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("WORKSPACE_ROOT", str(tmp_path))
    # 重新构造 settings（lru_cache 需清理）
    from app.config import get_settings

    get_settings.cache_clear()

    workspace = Workspace("test-conv")
    workspace.write("main/main.c", "int main(void){return 0;}")

    assert workspace.read("main/main.c").startswith("int main")

    with pytest.raises(ValueError):
        workspace.write("../escape.c", "bad")

    get_settings.cache_clear()


def test_workspace_list_files(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("WORKSPACE_ROOT", str(tmp_path))
    from app.config import get_settings

    get_settings.cache_clear()

    workspace = Workspace("conv-2")
    workspace.write("a.c", "x")
    workspace.write("sub/b.h", "y")

    paths = {entry.path for entry in workspace.list()}
    assert paths == {"a.c", "sub/b.h"}

    get_settings.cache_clear()
