from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .core.config import get_settings
from .core.errors import DatabaseConnectionError
from .core.logging import setup_logging
from .core.middleware import RequestSizeLimitMiddleware, register_exception_handlers
from .database.repository import create_repository
from .routes import (
    build_agent_router,
    build_conversations_router,
    build_executions_router,
    build_health_router,
    build_tools_router,
)
from .services.chat_service import ChatService
from .services.execution_service import ExecutionService


class _UnavailableRepository:
    """Allows FastAPI to boot and report 503 cleanly if PostgreSQL is unreachable at startup."""

    def __init__(self, reason: str) -> None:
        self.reason = reason

    def ping(self):
        return False, self.reason

    def __getattr__(self, _name: str):
        def _fail(*_args, **_kwargs):
            raise DatabaseConnectionError(self.reason)

        return _fail


def create_app(db_path: str | None = None) -> FastAPI:
    setup_logging()
    settings = get_settings()
    try:
        repo = create_repository(settings, db_path_override=db_path)
    except DatabaseConnectionError as exc:
        repo = _UnavailableRepository(str(exc))  # type: ignore

    execution_service = ExecutionService(repo)
    chat_service = ChatService(repo, execution_service, settings=settings)

    app = FastAPI(
        title="AgentX AI Backend",
        description="Autonomous LangGraph + LangChain AI Agent backend powered by Groq, Tavily, and PostgreSQL/SQLite persistence.",
        version="1.0.0",
    )

    app.add_middleware(RequestSizeLimitMiddleware, max_bytes=settings.max_request_bytes)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )
    register_exception_handlers(app)

    app.include_router(build_health_router(settings, repo, execution_service))
    app.include_router(build_agent_router(settings, repo, chat_service, execution_service))
    app.include_router(build_executions_router(execution_service))
    app.include_router(build_tools_router(settings))
    app.include_router(build_conversations_router(repo))

    return app


app = create_app()
