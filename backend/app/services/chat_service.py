from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional

from ..agents.graph import AgentXGraphRunner
from ..core.config import Settings, get_settings
from ..core.errors import AgentConfigurationError, AgentUpstreamError, sanitize_error_message
from ..database.repository import BaseRepository
from ..models.execution import MessageRecord
from .execution_service import ExecutionService


def _clock_now() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S")


class ChatService:
    def __init__(
        self,
        repo: BaseRepository,
        execution_service: ExecutionService,
        settings: Optional[Settings] = None,
        runner: Optional[AgentXGraphRunner] = None,
    ) -> None:
        self.repo = repo
        self.execution_service = execution_service
        self.settings = settings or get_settings()
        self.runner = runner or AgentXGraphRunner(settings=self.settings)

    def handle_chat(
        self,
        *,
        conversation_id: Optional[str],
        message: str,
        tools_enabled: Optional[Dict[str, bool]] = None,
        max_iterations: Optional[int] = None,
        on_event: Optional[Callable[[Dict[str, Any]], None]] = None,
    ) -> Dict[str, Any]:
        conv = self.repo.get_conversation(conversation_id) if conversation_id else None
        if conv is None:
            conv_id = conversation_id or f"conv-{uuid.uuid4().hex[:10]}"
            title = message[:42] + ("..." if len(message) > 42 else "")
            conv = self.repo.create_conversation(conv_id, title)
        elif not conv["messages"]:
            title = message[:42] + ("..." if len(message) > 42 else "")
            conv = self.repo.rename_conversation(conv["id"], title) or conv

        conv_id = conv["id"]
        history = [{"role": m["role"], "content": m["content"]} for m in conv["messages"]]

        user_msg = MessageRecord(
            id=f"msg-{uuid.uuid4().hex[:10]}",
            conversation_id=conv_id,
            role="user",
            content=message,
            timestamp=_clock_now(),
        )
        self.repo.append_message(user_msg)

        t0 = time.perf_counter()
        try:
            result = self.runner.run(
                user_message=message,
                history=history,
                tools_enabled=tools_enabled,
                max_iterations=max_iterations,
                on_event=on_event,
            )
        except (AgentConfigurationError, AgentUpstreamError) as exc:
            dur_ms = int(round((time.perf_counter() - t0) * 1000))
            clean_err = sanitize_error_message(str(exc))
            err_event = {
                "id": f"evt-{uuid.uuid4().hex[:8]}",
                "event_type": "AGENT_FAILED",
                "tool_name": None,
                "stepLabel": "ERROR",
                "title": "AGENT EXECUTION FAILED",
                "summary": clean_err,
                "status": "Failed",
                "durationLabel": "Failed",
                "duration_ms": dur_ms,
                "timestamp": _clock_now(),
                "payload": {"error": clean_err},
            }
            if on_event:
                on_event(err_event)
            self.execution_service.record_execution(
                conversation_id=conv_id,
                user_request=message,
                final_response=None,
                tools_used=[],
                tool_calls_count=0,
                events=[err_event],
                tool_logs=[],
                status="Failed",
                duration_ms=dur_ms,
                error_message=clean_err,
            )
            raise

        duration_sec = round(result["duration_ms"] / 1000.0, 2)
        assistant_msg = MessageRecord(
            id=f"msg-{uuid.uuid4().hex[:10]}",
            conversation_id=conv_id,
            role="assistant",
            content=result["final_response"],
            tool_calls=result["tool_calls"],
            sources=result["sources"],
            timestamp=_clock_now(),
            duration_sec=duration_sec,
        )
        self.repo.append_message(assistant_msg)

        execution_record = self.execution_service.record_execution(
            conversation_id=conv_id,
            user_request=message,
            final_response=result["final_response"],
            tools_used=result["tools_used"],
            tool_calls_count=len(result["tool_calls"]),
            events=result["events"],
            tool_logs=result.get("tool_logs", []),
            status="Successful",
            duration_ms=result["duration_ms"],
            error_message=None,
        )

        updated_conv = self.repo.get_conversation(conv_id)
        return {
            "conversation": updated_conv,
            "message": {
                "id": assistant_msg.id,
                "role": "assistant",
                "content": assistant_msg.content,
                "toolCalls": assistant_msg.tool_calls,
                "sources": assistant_msg.sources,
                "timestamp": assistant_msg.timestamp,
                "durationSec": assistant_msg.duration_sec,
            },
            "execution": execution_record,
        }
