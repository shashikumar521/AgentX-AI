from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter

from ..core.config import Settings, validate_required_config
from ..core.errors import DatabaseConnectionError
from ..services.execution_service import ExecutionService
from ..tools.python_executor import get_sandbox_status


def build_health_router(settings: Settings, repo, execution_service: ExecutionService) -> APIRouter:
    router = APIRouter(prefix="/api", tags=["health"])

    @router.get("/health")
    def health_check() -> Dict[str, Any]:
        sandbox_ok, sandbox_mode, sandbox_reason = get_sandbox_status(settings)
        db_ok, db_msg = repo.ping()
        completed_tasks = 0
        failed_tasks = 0
        total_executions = 0

        if db_ok:
            try:
                executions = execution_service.list_executions()
                total_executions = len(executions)
                completed_tasks = sum(1 for e in executions if e["status"] == "Successful")
                failed_tasks = sum(1 for e in executions if e["status"] == "Failed")
            except DatabaseConnectionError:
                db_ok = False

        warnings = validate_required_config(settings)
        if not sandbox_ok:
            warnings.append(sandbox_reason)
        if not db_ok:
            warnings.append(db_msg)

        if settings.groq_configured and settings.tavily_configured and sandbox_ok and db_ok:
            agent_status = "online"
        elif settings.groq_configured or settings.tavily_configured or sandbox_ok or db_ok:
            agent_status = "degraded"
        else:
            agent_status = "offline"

        return {
            "status": agent_status,
            "modelProvider": "Groq API",
            "modelName": settings.groq_model,
            "modelConfigured": settings.groq_configured,
            "databaseProvider": settings.database_provider_label,
            "databaseConnected": db_ok,
            "services": {
                "llm": {
                    "connected": settings.groq_configured,
                    "provider": "Groq",
                    "model": settings.groq_model,
                    "message": "Groq API key configured." if settings.groq_configured else "GROQ_API_KEY missing.",
                },
                "web_search": {
                    "connected": settings.tavily_configured,
                    "provider": "Tavily",
                    "message": "Tavily API key configured." if settings.tavily_configured else "TAVILY_API_KEY missing.",
                },
                "calculator": {
                    "connected": True,
                    "provider": "AST Safe Parser",
                    "message": "Deterministic math parser ready (arithmetic, %, powers, sqrt).",
                },
                "python_sandbox": {
                    "connected": sandbox_ok,
                    "provider": "Docker Sandbox" if sandbox_mode == "docker" else "Isolated Subprocess Sandbox",
                    "message": sandbox_reason,
                },
                "database": {
                    "connected": db_ok,
                    "provider": settings.database_provider_label,
                    "message": db_msg,
                },
            },
            "availableTools": sum(1 for ok in (settings.tavily_configured, True, sandbox_ok) if ok),
            "completedTasks": completed_tasks,
            "failedTasks": failed_tasks,
            "totalExecutions": total_executions,
            "configWarnings": warnings,
        }

    return router
