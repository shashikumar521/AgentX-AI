from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException

from ..core.config import Settings
from ..core.errors import sanitize_error_message
from ..schemas import CalculateToolRequest, PythonToolRequest, SearchToolRequest
from ..tools.calculator import CalculationError, calculate_expression
from ..tools.python_executor import (
    SandboxUnavailableError,
    execute_python_in_sandbox,
    get_sandbox_status,
)
from ..tools.web_search import WebSearchError, search_web


def build_tools_router(settings: Settings) -> APIRouter:
    router = APIRouter(prefix="/api", tags=["tools"])

    @router.get("/tools")
    def list_tools() -> List[Dict[str, Any]]:
        sandbox_ok, sandbox_mode, sandbox_reason = get_sandbox_status(settings)
        return [
            {
                "id": "web_search",
                "name": "Web Search",
                "description": "Search the internet via Tavily Search API for current information, statistics, and sources.",
                "status": "Available" if settings.tavily_configured else "Unavailable (Missing TAVILY_API_KEY)",
                "available": settings.tavily_configured,
                "reason": None if settings.tavily_configured else "Set TAVILY_API_KEY in backend environment.",
            },
            {
                "id": "calculator",
                "name": "Calculator",
                "description": "Deterministic AST math parser supporting arithmetic, percentages, powers, square roots, and parentheses.",
                "status": "Available",
                "available": True,
            },
            {
                "id": "python_sandbox",
                "name": "Python Code Executor (Restricted Environment)",
                "description": "Executes Python 3 code in a separate restricted child process or Docker container with import, resource, and timeout limits.",
                "status": (
                    "Docker Container Ready"
                    if sandbox_ok and sandbox_mode == "docker"
                    else "Restricted Subprocess Ready"
                    if sandbox_ok
                    else "Executor Unavailable"
                ),
                "available": sandbox_ok,
                "reason": sandbox_reason,
            },
        ]

    @router.post("/tools/search")
    def run_search_tool(body: SearchToolRequest):
        try:
            return search_web(body.query, max_results=body.max_results, settings=settings)
        except WebSearchError as exc:
            status = 503 if "unavailable" in str(exc).lower() or "not configured" in str(exc).lower() else 502
            raise HTTPException(status_code=status, detail=sanitize_error_message(str(exc))) from exc

    @router.post("/tools/calculate")
    def run_calculate_tool(body: CalculateToolRequest):
        try:
            res = calculate_expression(body.expression)
            return {
                "expression": res["expression"],
                "value": res["value"],
                "formatted": res["formatted"],
                "durationMs": res["duration_ms"],
            }
        except CalculationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.post("/tools/python")
    def run_python_tool(body: PythonToolRequest):
        try:
            return execute_python_in_sandbox(
                body.code,
                timeout_seconds=body.timeoutSeconds,
                settings=settings,
            )
        except SandboxUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

    return router
