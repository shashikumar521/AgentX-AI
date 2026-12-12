from __future__ import annotations

import asyncio
import json
import queue
import threading
from typing import Any, Dict

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from ..core.config import Settings
from ..core.errors import AgentConfigurationError, AgentUpstreamError, DatabaseConnectionError, sanitize_error_message
from ..schemas import ChatRequest
from ..services.chat_service import ChatService
from ..services.execution_service import ExecutionService
from ..tools.python_executor import get_sandbox_status


def build_agent_router(
    settings: Settings,
    repo,
    chat_service: ChatService,
    execution_service: ExecutionService,
) -> APIRouter:
    router = APIRouter(prefix="/api", tags=["agent"])

    @router.get("/agent/status")
    def agent_status() -> Dict[str, Any]:
        db_ok, _ = repo.ping()
        sandbox_ok, _, _ = get_sandbox_status(settings)
        executions = execution_service.list_executions() if db_ok else []
        completed_tasks = sum(1 for e in executions if e["status"] == "Successful")
        failed_tasks = sum(1 for e in executions if e["status"] == "Failed")

        active_tools = ["calculator"]
        if settings.tavily_configured:
            active_tools.insert(0, "web_search")
        if sandbox_ok:
            active_tools.append("python_sandbox")

        return {
            "ready": bool(settings.groq_configured and db_ok),
            "orchestrator": "LangChain + LangGraph StateGraph",
            "modelProvider": "Groq API",
            "modelName": settings.groq_model,
            "modelConfigured": settings.groq_configured,
            "databaseProvider": settings.database_provider_label,
            "databaseConnected": db_ok,
            "activeTools": active_tools,
            "totalExecutions": len(executions),
            "completedTasks": completed_tasks,
            "failedTasks": failed_tasks,
        }

    def _run_chat_sync(body: ChatRequest) -> Dict[str, Any]:
        run_cfg = body.settings
        tools_enabled = (
            run_cfg.toolsEnabled.model_dump()
            if run_cfg
            else {"web_search": True, "calculator": True, "python_sandbox": True}
        )
        max_iter = run_cfg.maxExecutionSteps if run_cfg else settings.max_agent_iterations
        try:
            return chat_service.handle_chat(
                conversation_id=body.conversation_id,
                message=body.message,
                tools_enabled=tools_enabled,
                max_iterations=max_iter,
            )
        except AgentConfigurationError as exc:
            raise HTTPException(status_code=503, detail=sanitize_error_message(str(exc))) from exc
        except AgentUpstreamError as exc:
            raise HTTPException(status_code=502, detail=sanitize_error_message(str(exc))) from exc
        except DatabaseConnectionError as exc:
            raise HTTPException(status_code=503, detail=sanitize_error_message(str(exc))) from exc

    async def _run_chat_stream(body: ChatRequest):
        run_cfg = body.settings
        tools_enabled = (
            run_cfg.toolsEnabled.model_dump()
            if run_cfg
            else {"web_search": True, "calculator": True, "python_sandbox": True}
        )
        max_iter = run_cfg.maxExecutionSteps if run_cfg else settings.max_agent_iterations

        event_q: queue.Queue[tuple[str, Any]] = queue.Queue()

        def worker() -> None:
            try:
                result = chat_service.handle_chat(
                    conversation_id=body.conversation_id,
                    message=body.message,
                    tools_enabled=tools_enabled,
                    max_iterations=max_iter,
                    on_event=lambda evt: event_q.put(("event", evt)),
                )
                event_q.put(("done", result))
            except (AgentConfigurationError, AgentUpstreamError, DatabaseConnectionError) as exc:
                event_q.put(("error", sanitize_error_message(str(exc))))
            except Exception as exc:
                event_q.put(("error", sanitize_error_message(str(exc))))

        threading.Thread(target=worker, daemon=True).start()

        async def sse_generator():
            while True:
                try:
                    kind, payload = event_q.get_nowait()
                except queue.Empty:
                    await asyncio.sleep(0.05)
                    continue

                yield f"event: {kind}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"
                if kind in ("done", "error"):
                    break

        return StreamingResponse(
            sse_generator(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    @router.post("/agent/chat")
    def agent_chat(body: ChatRequest):
        return _run_chat_sync(body)

    @router.post("/agent/chat/stream")
    async def agent_chat_stream(body: ChatRequest):
        return await _run_chat_stream(body)

    @router.post("/chat")
    def chat_alias(body: ChatRequest):
        return _run_chat_sync(body)

    @router.post("/chat/stream")
    async def chat_stream_alias(body: ChatRequest):
        return await _run_chat_stream(body)

    return router
