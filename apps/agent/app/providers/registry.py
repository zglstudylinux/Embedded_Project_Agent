"""多模型 Provider 适配层。

所有厂商统一走 OpenAI 兼容协议；差异通过 ProviderSpec 描述，
避免在业务代码里散落 if provider == ... 判断。
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from openai import AsyncOpenAI


@dataclass(frozen=True, slots=True)
class ProviderSpec:
    id: str
    name: str
    base_url: str
    supports_tools: bool = True
    supports_vision: bool = False
    supports_reasoning: bool = False
    default_model: str = ""
    # 部分厂商对 tools schema 有额外限制
    tool_schema_mode: Literal["strict", "loose"] = "strict"


PROVIDERS: dict[str, ProviderSpec] = {
    "deepseek": ProviderSpec(
        id="deepseek",
        name="DeepSeek",
        base_url="https://api.deepseek.com",
        supports_tools=True,
        supports_reasoning=True,
        default_model="deepseek-chat",
    ),
    "zhipu": ProviderSpec(
        id="zhipu",
        name="智谱 GLM",
        base_url="https://open.bigmodel.cn/api/paas/v4",
        supports_tools=True,
        supports_vision=True,
        supports_reasoning=True,
        default_model="glm-4-plus",
        tool_schema_mode="loose",
    ),
    "moonshot": ProviderSpec(
        id="moonshot",
        name="Moonshot",
        base_url="https://api.moonshot.cn/v1",
        supports_tools=True,
        default_model="moonshot-v1-8k",
    ),
    "qwen": ProviderSpec(
        id="qwen",
        name="通义千问",
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
        supports_tools=True,
        supports_vision=True,
        default_model="qwen-plus",
    ),
    "openai": ProviderSpec(
        id="openai",
        name="OpenAI",
        base_url="https://api.openai.com/v1",
        supports_tools=True,
        supports_vision=True,
        supports_reasoning=True,
        default_model="gpt-4o-mini",
    ),
}


def build_client(provider: str, base_url: str | None, api_key: str) -> AsyncOpenAI:
    spec = PROVIDERS.get(provider)
    resolved_base = base_url or (spec.base_url if spec else "")
    if not resolved_base:
        raise ValueError(f"厂商 {provider} 缺少 base_url")

    return AsyncOpenAI(api_key=api_key, base_url=resolved_base, timeout=120.0)


def resolve_model(provider: str, requested: str | None) -> str:
    spec = PROVIDERS.get(provider)
    return requested or (spec.default_model if spec else "")


def supports(provider: str, capability: str) -> bool:
    spec = PROVIDERS.get(provider)
    if spec is None:
        return False
    return {
        "tools": spec.supports_tools,
        "vision": spec.supports_vision,
        "reasoning": spec.supports_reasoning,
    }.get(capability, False)
