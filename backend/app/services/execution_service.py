from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from ..database.repository import BaseRepository, utc_now_iso
from ..models.execution import ExecutionRecordModel, ToolExecutionLogRecord


class ExecutionService:
    def __init__(self, repo: BaseRepository) -> None:
        self.repo = repo

    def record_execution(
        self,
        *,
        conversation_id: str,
        user_request: str,
        final_response: Optional[str],
        tools_used: List[str],
        tool_calls_count: int,
        events: List[Dict[str, Any]],
        tool_logs: Optional[List[Dict[str, Any]]] = None,
        status: str,
        duration_ms: int,
        error_message: Optional[str] = None,
    ) -> Dict[str, Any]:
        exec_id = f"exec-{uuid.uuid4().hex[:10]}"
        tools_str = ", ".join(tools_used) if tools_used else "direct_llm"
        now = utc_now_iso()

        log_models: List[ToolExecutionLogRecord] = []
        for idx, lg in enumerate(tool_logs or [], start=1):
            log_models.append(
                ToolExecutionLogRecord(
                    id=f"tlog-{uuid.uuid4().hex[:10]}",
                    execution_id=exec_id,
                    step_order=int(lg.get("step_order", idx)),
                    tool_name=str(lg.get("tool_name", "")),
                    tool_input=lg.get("tool_input", {}),
                    tool_output=lg.get("tool_output", {}),
                    status=str(lg.get("status", "Completed")),
                    duration_ms=int(lg.get("duration_ms", 0)),
                    error_message=lg.get("error_message"),
                    created_at=str(lg.get("created_at") or now),
                )
            )

        record = ExecutionRecordModel(
            id=exec_id,
            conversation_id=conversation_id,
            user_request=user_request,
            final_response=final_response,
            tools_used=tools_str,
            tool_calls_count=tool_calls_count,
            events=events,
            status=status,
            created_at=now,
            duration_ms=duration_ms,
            error_message=error_message,
            tool_logs=log_models,
        )
        self.repo.save_execution(record)
        saved = self.repo.get_execution(exec_id)
        return saved or {
            "id": exec_id,
            "conversationId": conversation_id,
            "task": user_request,
            "finalResponse": final_response,
            "tools": tools_str,
            "calls": tool_calls_count,
            "status": status,
            "errorMessage": error_message,
            "durationMs": duration_ms,
            "events": events,
            "toolLogs": [],
        }

    def list_executions(self) -> List[Dict[str, Any]]:
        return self.repo.list_executions()

    def get_execution(self, execution_id: str) -> Optional[Dict[str, Any]]:
        return self.repo.get_execution(execution_id)

    def delete_execution(self, execution_id: str) -> bool:
        return self.repo.delete_execution(execution_id)
