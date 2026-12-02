"""应用配置：环境变量集中管理，启动时校验。"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env.local", ".env", "../../.env.local", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # 服务
    app_name: str = "embedded-agent"
    debug: bool = False
    port: int = 8001

    # 鉴权
    agent_jwt_secret: str = "dev-agent-secret-change-me"
    agent_jwt_algorithm: str = "HS256"

    # 内部 API（NestJS）
    api_base_url: str = "http://127.0.0.1:8000"
    internal_api_key: str = "dev-internal-key"

    # RAGFlow
    ragflow_base_url: str = "http://127.0.0.1:9380"
    ragflow_api_key: str = ""

    # 工作区
    workspace_root: str = "./.data/workspaces"
    max_workspace_files: int = 500

    # 模型默认参数
    default_temperature: float = 0.3
    max_output_tokens: int = 8192


@lru_cache
def get_settings() -> Settings:
    return Settings()
