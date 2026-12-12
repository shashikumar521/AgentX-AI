from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List

_PLACEHOLDER_VALUES = {
    "",
    "your_groq_api_key",
    "MY_GROQ_API_KEY",
    "your_tavily_api_key",
    "MY_TAVILY_API_KEY",
    "your_postgresql_connection_string",
    "your_supported_groq_model",
}


def _load_dotenv_if_present() -> None:
    try:
        from dotenv import load_dotenv  # type: ignore

        load_dotenv()
        return
    except ImportError:
        pass

    for candidate in (
        Path.cwd() / ".env",
        Path(__file__).resolve().parent.parent.parent / ".env",
        Path(__file__).resolve().parent.parent.parent.parent / ".env",
    ):
        if not candidate.is_file():
            continue
        for raw_line in candidate.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val


_load_dotenv_if_present()


def _clean_env_secret(raw: str) -> str:
    val = (raw or "").strip()
    return "" if val in _PLACEHOLDER_VALUES else val


def normalize_sqlalchemy_url(raw_url: str) -> str:
    url = _clean_env_secret(raw_url) or "sqlite:///./agentx.db"
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://") and not url.startswith("postgresql+"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


@dataclass(frozen=True)
class Settings:
    groq_api_key: str = field(default_factory=lambda: _clean_env_secret(os.getenv("GROQ_API_KEY", "")))
    groq_model: str = field(
        default_factory=lambda: _clean_env_secret(os.getenv("GROQ_MODEL", ""))
        or "llama-3.3-70b-versatile"
    )
    tavily_api_key: str = field(default_factory=lambda: _clean_env_secret(os.getenv("TAVILY_API_KEY", "")))
    database_url: str = field(
        default_factory=lambda: _clean_env_secret(os.getenv("DATABASE_URL", ""))
        or "sqlite:///./agentx.db"
    )
    fastapi_backend_url: str = field(default_factory=lambda: os.getenv("FASTAPI_BACKEND_URL", "").strip())
    cors_origins: List[str] = field(
        default_factory=lambda: [
            origin.strip()
            for origin in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173",
            ).split(",")
            if origin.strip()
        ]
    )
    python_sandbox_mode: str = field(
        default_factory=lambda: os.getenv("PYTHON_SANDBOX_MODE", "auto").strip().lower() or "auto"
    )
    python_sandbox_image: str = field(
        default_factory=lambda: os.getenv("PYTHON_SANDBOX_IMAGE", "agentx-python-sandbox:latest").strip()
        or "agentx-python-sandbox:latest"
    )
    tool_timeout_seconds: int = field(
        default_factory=lambda: max(5, min(60, int(os.getenv("TOOL_TIMEOUT_SECONDS", "15"))))
    )
    max_agent_iterations: int = field(
        default_factory=lambda: max(1, min(25, int(os.getenv("MAX_AGENT_ITERATIONS", "10"))))
    )
    max_request_bytes: int = field(
        default_factory=lambda: max(4096, int(os.getenv("MAX_REQUEST_BYTES", str(1024 * 1024))))
    )

    @property
    def groq_configured(self) -> bool:
        return bool(self.groq_api_key and self.groq_api_key not in _PLACEHOLDER_VALUES)

    @property
    def tavily_configured(self) -> bool:
        return bool(self.tavily_api_key and self.tavily_api_key not in _PLACEHOLDER_VALUES)

    @property
    def is_postgres(self) -> bool:
        lower = self.database_url.lower()
        return lower.startswith("postgres://") or lower.startswith("postgresql")

    @property
    def sqlalchemy_database_url(self) -> str:
        return normalize_sqlalchemy_url(self.database_url)

    @property
    def sqlite_path(self) -> str:
        url = self.database_url
        if url.startswith("sqlite:///"):
            return url[len("sqlite:///") :] or "./agentx.db"
        return "./agentx.db"

    @property
    def database_provider_label(self) -> str:
        if self.is_postgres:
            return "PostgreSQL"
        return "Local Development (SQLite)"


def get_settings() -> Settings:
    return Settings()


def validate_required_config(settings: Settings) -> list[str]:
    warnings: list[str] = []
    if not settings.groq_configured:
        warnings.append("GROQ_API_KEY is not configured; Groq LLM agent inference is unavailable.")
    if not settings.tavily_configured:
        warnings.append("TAVILY_API_KEY is not configured; Tavily web search tool is unavailable.")
    return warnings
