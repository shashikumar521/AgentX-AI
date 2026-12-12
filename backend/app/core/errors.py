from __future__ import annotations

import re

_SECRET_PATTERN = re.compile(
    r"(gsk_[A-Za-z0-9_]+|tvly-[A-Za-z0-9_-]+|postgres(?:ql)?(?:\+\w+)?://[^\s\"']+|Bearer\s+[A-Za-z0-9._-]+)"
)


def sanitize_error_message(message: str) -> str:
    """Strip API keys, DB credentials, and bearer tokens before surfacing errors to clients."""
    cleaned = _SECRET_PATTERN.sub("[REDACTED]", str(message or "An unexpected error occurred."))
    return cleaned[:500]


class DatabaseConnectionError(RuntimeError):
    """Raised when Neon PostgreSQL or SQLite storage cannot be reached or initialized."""


class AgentConfigurationError(RuntimeError):
    """Raised when Groq LLM credentials or configuration are missing or invalid."""


class AgentUpstreamError(RuntimeError):
    """Raised when Groq LLM API fails, times out, or hits rate limits."""
