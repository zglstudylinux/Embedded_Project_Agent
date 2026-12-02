"""JWT 校验 + 内部凭证解析。"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import HTTPException, status
from jose import JWTError, jwt

from app.config import get_settings


@dataclass(slots=True)
class AgentClaims:
    user_id: str
    phone: str
    role: str


def verify_agent_token(token: str) -> AgentClaims:
    """校验 NestJS 签发的短时 agent token。"""
    settings = get_settings()
    try:
        payload: dict[str, Any] = jwt.decode(
            token,
            settings.agent_jwt_secret,
            algorithms=[settings.agent_jwt_algorithm],
        )
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="agent token 无效或已过期",
        ) from exc

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="token 缺少用户标识",
        )

    return AgentClaims(
        user_id=str(user_id),
        phone=str(payload.get("phone", "")),
        role=str(payload.get("role", "user")),
    )


@dataclass(slots=True)
class ResolvedCredential:
    provider: str
    base_url: str
    api_key: str
    capabilities: list[str]


class CredentialResolver:
    """通过内部接口获取用户解封后的模型凭证，仅在内存中持有。"""

    def __init__(self) -> None:
        self._settings = get_settings()
        self._cache: dict[str, ResolvedCredential] = {}

    async def resolve(self, user_id: str, credential_id: str | None = None) -> ResolvedCredential:
        cache_key = f"{user_id}:{credential_id or 'default'}"
        if cache_key in self._cache:
            return self._cache[cache_key]

        url = f"{self._settings.api_base_url}/api/internal/credentials/resolve"
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                url,
                json={"userId": user_id, "credentialId": credential_id},
                headers={"x-internal-key": self._settings.internal_api_key},
            )

        if response.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="未找到可用的模型凭证，请先在设置页填写 API Key",
            )

        data = response.json()
        credential = ResolvedCredential(
            provider=data["provider"],
            base_url=data["baseUrl"],
            api_key=data["apiKey"],
            capabilities=list(data.get("capabilities") or []),
        )
        # 短生命周期缓存，避免每轮对话重复解封
        self._cache[cache_key] = credential
        return credential

    def invalidate(self, user_id: str) -> None:
        for key in [k for k in self._cache if k.startswith(f"{user_id}:")]:
            self._cache.pop(key, None)


credential_resolver = CredentialResolver()
