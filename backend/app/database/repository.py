from __future__ import annotations

import json
import sqlite3
import threading
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from ..core.config import Settings
from ..core.errors import DatabaseConnectionError, sanitize_error_message
from ..models.execution import (
    HAS_SQLALCHEMY,
    ConversationORM,
    ExecutionORM,
    ExecutionRecordModel,
    MessageORM,
    MessageRecord,
    ToolExecutionLogORM,
)
from .connection import (
    create_sqlalchemy_engine,
    get_sqlite_connection,
    init_sqlalchemy_schema,
    init_sqlite_schema,
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _safe_json_loads(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return default


def format_display_datetime(iso_str: str) -> str:
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        return dt.strftime("%Y-%m-%d %H:%M")
    except ValueError:
        return iso_str[:16].replace("T", " ")


def format_relative_time(iso_str: str) -> str:
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        diff = max(0, int((datetime.now(timezone.utc) - dt).total_seconds()))
        if diff < 60:
            return "now"
        if diff < 3600:
            return f"{diff // 60}m"
        if diff < 86400:
            return f"{diff // 3600}h"
        return f"{diff // 86400}d"
    except ValueError:
        return "now"


class BaseRepository(ABC):
    """Abstract storage repository supporting Neon PostgreSQL (SQLAlchemy) and local SQLite."""

    @abstractmethod
    def ping(self) -> Tuple[bool, str]:
        raise NotImplementedError

    @abstractmethod
    def list_conversations(self) -> List[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def get_conversation(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def create_conversation(self, conversation_id: str, title: str) -> Dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    def rename_conversation(self, conversation_id: str, title: str) -> Optional[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def delete_conversation(self, conversation_id: str) -> bool:
        raise NotImplementedError

    @abstractmethod
    def clear_conversation_messages(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def append_message(self, message: MessageRecord) -> None:
        raise NotImplementedError

    @abstractmethod
    def save_execution(self, execution: ExecutionRecordModel) -> None:
        raise NotImplementedError

    @abstractmethod
    def list_executions(self) -> List[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def get_execution(self, execution_id: str) -> Optional[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def delete_execution(self, execution_id: str) -> bool:
        raise NotImplementedError


def _build_execution_dict(
    *,
    exec_id: str,
    conversation_id: str,
    user_request: str,
    final_response: Optional[str],
    tools_used: str,
    tool_calls_count: int,
    events: List[Dict[str, Any]],
    tool_logs: List[Dict[str, Any]],
    status: str,
    error_message: Optional[str],
    created_at: str,
    duration_ms: int,
) -> Dict[str, Any]:
    return {
        "id": exec_id,
        "conversationId": conversation_id,
        "task": user_request,
        "finalResponse": final_response,
        "tools": tools_used,
        "calls": int(tool_calls_count),
        "status": status,
        "errorMessage": error_message,
        "datetime": format_display_datetime(created_at),
        "duration": f"{duration_ms / 1000.0:.2f}s",
        "durationMs": int(duration_ms),
        "events": events,
        "toolLogs": tool_logs,
        "payload": {
            "executionId": exec_id,
            "tools": tools_used,
            "errorMessage": error_message,
            "events": [f"{e.get('stepLabel', '')} · {e.get('title', '')}: {e.get('summary', '')}" for e in events],
            "toolLogs": tool_logs,
            "finalResponse": final_response,
        },
    }


class SQLAlchemyRepository(BaseRepository):
    """Production SQLAlchemy ORM repository for Neon PostgreSQL (and SQLAlchemy SQLite)."""

    def __init__(self, settings: Settings) -> None:
        from sqlalchemy.orm import sessionmaker

        self.settings = settings
        self.engine = create_sqlalchemy_engine(settings)
        init_sqlalchemy_schema(self.engine)
        self._SessionLocal = sessionmaker(bind=self.engine, autoflush=False, autocommit=False, expire_on_commit=False)

    def close(self) -> None:
        self.engine.dispose()

    def ping(self) -> Tuple[bool, str]:
        from sqlalchemy import text

        try:
            with self.engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return True, f"{self.settings.database_provider_label} connected."
        except Exception as exc:
            return False, f"{self.settings.database_provider_label} unavailable: {sanitize_error_message(str(exc))}"

    def _hydrate_conversation(self, session, conv: ConversationORM) -> Dict[str, Any]:
        from sqlalchemy import desc, select

        msg_rows = (
            session.execute(
                select(MessageORM)
                .where(MessageORM.conversation_id == conv.id)
                .order_by(MessageORM.created_order.asc())
            )
            .scalars()
            .all()
        )
        latest_exec = (
            session.execute(
                select(ExecutionORM)
                .where(ExecutionORM.conversation_id == conv.id)
                .order_by(desc(ExecutionORM.created_at))
                .limit(1)
            )
            .scalars()
            .first()
        )

        activity_steps: List[Dict[str, Any]] = []
        activity_duration_sec = 0.0
        if latest_exec:
            try:
                activity_steps = json.loads(latest_exec.events_json or "[]")
            except json.JSONDecodeError:
                activity_steps = []
            activity_duration_sec = round(float(latest_exec.duration_ms or 0) / 1000.0, 2)

        return {
            "id": conv.id,
            "title": conv.title,
            "time": format_relative_time(conv.updated_at),
            "createdAt": conv.created_at,
            "updatedAt": conv.updated_at,
            "messages": [
                {
                    "id": m.id,
                    "role": m.role,
                    "content": m.content,
                    "toolCalls": _safe_json_loads(m.tool_calls_json, []),
                    "sources": _safe_json_loads(m.sources_json, []),
                    "timestamp": m.timestamp,
                    "durationSec": m.duration_sec,
                }
                for m in msg_rows
            ],
            "activitySteps": activity_steps,
            "activityDurationSec": activity_duration_sec,
        }

    def _hydrate_execution(self, session, row: ExecutionORM) -> Dict[str, Any]:
        from sqlalchemy import select

        logs_orm = (
            session.execute(
                select(ToolExecutionLogORM)
                .where(ToolExecutionLogORM.execution_id == row.id)
                .order_by(ToolExecutionLogORM.step_order.asc())
            )
            .scalars()
            .all()
        )
        tool_logs = [
            {
                "id": lg.id,
                "executionId": lg.execution_id,
                "stepOrder": lg.step_order,
                "toolName": lg.tool_name,
                "toolInput": _safe_json_loads(lg.tool_input_json, {}),
                "toolOutput": _safe_json_loads(lg.tool_output_json, {}),
                "status": lg.status,
                "durationMs": lg.duration_ms,
                "errorMessage": lg.error_message,
                "createdAt": lg.created_at,
            }
            for lg in logs_orm
        ]
        return _build_execution_dict(
            exec_id=row.id,
            conversation_id=row.conversation_id,
            user_request=row.user_request,
            final_response=row.final_response,
            tools_used=row.tools_used,
            tool_calls_count=row.tool_calls_count,
            events=_safe_json_loads(row.events_json, []),
            tool_logs=tool_logs,
            status=row.status,
            error_message=row.error_message,
            created_at=row.created_at,
            duration_ms=row.duration_ms,
        )

    def list_conversations(self) -> List[Dict[str, Any]]:
        from sqlalchemy import desc, select

        try:
            with self._SessionLocal() as session:
                rows = session.execute(select(ConversationORM).order_by(desc(ConversationORM.updated_at))).scalars().all()
                return [self._hydrate_conversation(session, r) for r in rows]
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to read conversations: {sanitize_error_message(str(exc))}") from exc

    def get_conversation(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        try:
            with self._SessionLocal() as session:
                row = session.get(ConversationORM, conversation_id)
                return self._hydrate_conversation(session, row) if row else None
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to read conversation: {sanitize_error_message(str(exc))}") from exc

    def create_conversation(self, conversation_id: str, title: str) -> Dict[str, Any]:
        now = utc_now_iso()
        try:
            with self._SessionLocal() as session:
                conv = ConversationORM(id=conversation_id, title=title, created_at=now, updated_at=now)
                session.add(conv)
                session.commit()
                session.refresh(conv)
                return self._hydrate_conversation(session, conv)
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to create conversation: {sanitize_error_message(str(exc))}") from exc

    def rename_conversation(self, conversation_id: str, title: str) -> Optional[Dict[str, Any]]:
        now = utc_now_iso()
        try:
            with self._SessionLocal() as session:
                conv = session.get(ConversationORM, conversation_id)
                if not conv:
                    return None
                conv.title = title
                conv.updated_at = now
                session.commit()
                session.refresh(conv)
                return self._hydrate_conversation(session, conv)
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to rename conversation: {sanitize_error_message(str(exc))}") from exc

    def delete_conversation(self, conversation_id: str) -> bool:
        try:
            with self._SessionLocal() as session:
                conv = session.get(ConversationORM, conversation_id)
                if not conv:
                    return False
                session.delete(conv)
                session.commit()
                return True
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to delete conversation: {sanitize_error_message(str(exc))}") from exc

    def clear_conversation_messages(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        from sqlalchemy import delete

        now = utc_now_iso()
        try:
            with self._SessionLocal() as session:
                conv = session.get(ConversationORM, conversation_id)
                if not conv:
                    return None
                session.execute(delete(MessageORM).where(MessageORM.conversation_id == conversation_id))
                conv.updated_at = now
                session.commit()
                session.refresh(conv)
                return self._hydrate_conversation(session, conv)
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to clear conversation: {sanitize_error_message(str(exc))}") from exc

    def append_message(self, message: MessageRecord) -> None:
        from sqlalchemy import func, select

        now = utc_now_iso()
        try:
            with self._SessionLocal() as session:
                max_order = session.execute(
                    select(func.coalesce(func.max(MessageORM.created_order), 0)).where(
                        MessageORM.conversation_id == message.conversation_id
                    )
                ).scalar_one()
                msg_orm = MessageORM(
                    id=message.id,
                    conversation_id=message.conversation_id,
                    role=message.role,
                    content=message.content,
                    tool_calls_json=json.dumps(message.tool_calls),
                    sources_json=json.dumps(message.sources),
                    timestamp=message.timestamp,
                    duration_sec=message.duration_sec,
                    created_order=int(max_order) + 1,
                )
                session.add(msg_orm)
                conv = session.get(ConversationORM, message.conversation_id)
                if conv:
                    conv.updated_at = now
                session.commit()
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to persist message: {sanitize_error_message(str(exc))}") from exc

    def save_execution(self, execution: ExecutionRecordModel) -> None:
        try:
            with self._SessionLocal() as session:
                exec_orm = ExecutionORM(
                    id=execution.id,
                    conversation_id=execution.conversation_id,
                    user_request=execution.user_request,
                    final_response=execution.final_response,
                    tools_used=execution.tools_used,
                    tool_calls_count=execution.tool_calls_count,
                    events_json=json.dumps(execution.events),
                    status=execution.status,
                    error_message=execution.error_message,
                    created_at=execution.created_at,
                    duration_ms=execution.duration_ms,
                )
                session.add(exec_orm)
                for lg in execution.tool_logs:
                    session.add(
                        ToolExecutionLogORM(
                            id=lg.id,
                            execution_id=execution.id,
                            step_order=lg.step_order,
                            tool_name=lg.tool_name,
                            tool_input_json=json.dumps(lg.tool_input, ensure_ascii=False),
                            tool_output_json=json.dumps(lg.tool_output, ensure_ascii=False),
                            status=lg.status,
                            duration_ms=lg.duration_ms,
                            error_message=lg.error_message,
                            created_at=lg.created_at,
                        )
                    )
                session.commit()
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to save execution trace: {sanitize_error_message(str(exc))}") from exc

    def list_executions(self) -> List[Dict[str, Any]]:
        from sqlalchemy import desc, select

        try:
            with self._SessionLocal() as session:
                rows = session.execute(select(ExecutionORM).order_by(desc(ExecutionORM.created_at))).scalars().all()
                return [self._hydrate_execution(session, r) for r in rows]
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to list executions: {sanitize_error_message(str(exc))}") from exc

    def get_execution(self, execution_id: str) -> Optional[Dict[str, Any]]:
        try:
            with self._SessionLocal() as session:
                row = session.get(ExecutionORM, execution_id)
                return self._hydrate_execution(session, row) if row else None
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to fetch execution: {sanitize_error_message(str(exc))}") from exc

    def delete_execution(self, execution_id: str) -> bool:
        try:
            with self._SessionLocal() as session:
                row = session.get(ExecutionORM, execution_id)
                if not row:
                    return False
                session.delete(row)
                session.commit()
                return True
        except Exception as exc:
            raise DatabaseConnectionError(f"Unable to delete execution: {sanitize_error_message(str(exc))}") from exc


class SQLiteRepository(BaseRepository):
    """Thread-safe parameterized SQLite repository (works with stdlib sqlite3 even without SQLAlchemy)."""

    def __init__(self, db_path: str = "./agentx.db") -> None:
        self._lock = threading.Lock()
        self._conn: sqlite3.Connection = get_sqlite_connection(db_path)
        init_sqlite_schema(self._conn)

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def ping(self) -> Tuple[bool, str]:
        try:
            with self._lock:
                self._conn.execute("SELECT 1").fetchone()
            return True, "SQLite connected."
        except Exception as exc:
            return False, f"SQLite unavailable: {sanitize_error_message(str(exc))}"

    def _hydrate_conversation(self, row: sqlite3.Row) -> Dict[str, Any]:
        conv_id = row["id"]
        msg_rows = self._conn.execute(
            """
            SELECT id, conversation_id, role, content, tool_calls_json, sources_json, timestamp, duration_sec
            FROM messages
            WHERE conversation_id = ?
            ORDER BY created_order ASC
            """,
            (conv_id,),
        ).fetchall()

        exec_row = self._conn.execute(
            """
            SELECT events_json, duration_ms
            FROM executions
            WHERE conversation_id = ?
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (conv_id,),
        ).fetchone()

        activity_steps: List[Dict[str, Any]] = []
        activity_duration_sec = 0.0
        if exec_row:
            try:
                activity_steps = json.loads(exec_row["events_json"] or "[]")
            except json.JSONDecodeError:
                activity_steps = []
            activity_duration_sec = round(float(exec_row["duration_ms"] or 0) / 1000.0, 2)

        messages: List[Dict[str, Any]] = [
            {
                "id": m["id"],
                "role": m["role"],
                "content": m["content"],
                "toolCalls": _safe_json_loads(m["tool_calls_json"], []),
                "sources": _safe_json_loads(m["sources_json"], []),
                "timestamp": m["timestamp"],
                "durationSec": m["duration_sec"],
            }
            for m in msg_rows
        ]

        return {
            "id": conv_id,
            "title": row["title"],
            "time": format_relative_time(row["updated_at"]),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "messages": messages,
            "activitySteps": activity_steps,
            "activityDurationSec": activity_duration_sec,
        }

    def _hydrate_execution(self, row: sqlite3.Row) -> Dict[str, Any]:
        log_rows = self._conn.execute(
            """
            SELECT id, execution_id, step_order, tool_name, tool_input_json, tool_output_json,
                   status, duration_ms, error_message, created_at
            FROM tool_execution_logs
            WHERE execution_id = ?
            ORDER BY step_order ASC
            """,
            (row["id"],),
        ).fetchall()
        tool_logs = [
            {
                "id": lg["id"],
                "executionId": lg["execution_id"],
                "stepOrder": int(lg["step_order"]),
                "toolName": lg["tool_name"],
                "toolInput": _safe_json_loads(lg["tool_input_json"], {}),
                "toolOutput": _safe_json_loads(lg["tool_output_json"], {}),
                "status": lg["status"],
                "durationMs": int(lg["duration_ms"]),
                "errorMessage": lg["error_message"],
                "createdAt": lg["created_at"],
            }
            for lg in log_rows
        ]
        return _build_execution_dict(
            exec_id=row["id"],
            conversation_id=row["conversation_id"],
            user_request=row["user_request"],
            final_response=row["final_response"],
            tools_used=row["tools_used"],
            tool_calls_count=int(row["tool_calls_count"]),
            events=_safe_json_loads(row["events_json"], []),
            tool_logs=tool_logs,
            status=row["status"],
            error_message=row["error_message"],
            created_at=row["created_at"],
            duration_ms=int(row["duration_ms"] or 0),
        )

    def list_conversations(self) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC"
            ).fetchall()
            return [self._hydrate_conversation(r) for r in rows]

    def get_conversation(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
            return self._hydrate_conversation(row) if row else None

    def create_conversation(self, conversation_id: str, title: str) -> Dict[str, Any]:
        now = utc_now_iso()
        with self._lock:
            self._conn.execute(
                "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
                (conversation_id, title, now, now),
            )
            self._conn.commit()
            row = self._conn.execute(
                "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
            return self._hydrate_conversation(row)

    def rename_conversation(self, conversation_id: str, title: str) -> Optional[Dict[str, Any]]:
        now = utc_now_iso()
        with self._lock:
            cur = self._conn.execute(
                "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
                (title, now, conversation_id),
            )
            self._conn.commit()
            if cur.rowcount == 0:
                return None
            row = self._conn.execute(
                "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
            return self._hydrate_conversation(row) if row else None

    def delete_conversation(self, conversation_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
            self._conn.commit()
            return cur.rowcount > 0

    def clear_conversation_messages(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        now = utc_now_iso()
        with self._lock:
            row = self._conn.execute("SELECT id FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
            if not row:
                return None
            self._conn.execute("DELETE FROM messages WHERE conversation_id = ?", (conversation_id,))
            self._conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, conversation_id))
            self._conn.commit()
            updated = self._conn.execute(
                "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
            return self._hydrate_conversation(updated)

    def append_message(self, message: MessageRecord) -> None:
        now = utc_now_iso()
        with self._lock:
            count_row = self._conn.execute(
                "SELECT COALESCE(MAX(created_order), 0) AS max_order FROM messages WHERE conversation_id = ?",
                (message.conversation_id,),
            ).fetchone()
            next_order = int(count_row["max_order"]) + 1 if count_row else 1
            self._conn.execute(
                """
                INSERT INTO messages (
                    id, conversation_id, role, content, tool_calls_json, sources_json, timestamp, duration_sec, created_order
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    message.id,
                    message.conversation_id,
                    message.role,
                    message.content,
                    json.dumps(message.tool_calls),
                    json.dumps(message.sources),
                    message.timestamp,
                    message.duration_sec,
                    next_order,
                ),
            )
            self._conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, message.conversation_id))
            self._conn.commit()

    def save_execution(self, execution: ExecutionRecordModel) -> None:
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO executions (
                    id, conversation_id, user_request, final_response, tools_used,
                    tool_calls_count, events_json, status, error_message, created_at, duration_ms
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    execution.id,
                    execution.conversation_id,
                    execution.user_request,
                    execution.final_response,
                    execution.tools_used,
                    execution.tool_calls_count,
                    json.dumps(execution.events),
                    execution.status,
                    execution.error_message,
                    execution.created_at,
                    execution.duration_ms,
                ),
            )
            for lg in execution.tool_logs:
                self._conn.execute(
                    """
                    INSERT INTO tool_execution_logs (
                        id, execution_id, step_order, tool_name, tool_input_json, tool_output_json,
                        status, duration_ms, error_message, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        lg.id,
                        execution.id,
                        lg.step_order,
                        lg.tool_name,
                        json.dumps(lg.tool_input, ensure_ascii=False),
                        json.dumps(lg.tool_output, ensure_ascii=False),
                        lg.status,
                        lg.duration_ms,
                        lg.error_message,
                        lg.created_at,
                    ),
                )
            self._conn.commit()

    def list_executions(self) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, conversation_id, user_request, final_response, tools_used,
                       tool_calls_count, events_json, status, error_message, created_at, duration_ms
                FROM executions
                ORDER BY created_at DESC
                """
            ).fetchall()
            return [self._hydrate_execution(r) for r in rows]

    def get_execution(self, execution_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, conversation_id, user_request, final_response, tools_used,
                       tool_calls_count, events_json, status, error_message, created_at, duration_ms
                FROM executions
                WHERE id = ?
                """,
                (execution_id,),
            ).fetchone()
            return self._hydrate_execution(row) if row else None

    def delete_execution(self, execution_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM executions WHERE id = ?", (execution_id,))
            self._conn.commit()
            return cur.rowcount > 0


def create_repository(settings: Settings, db_path_override: Optional[str] = None) -> BaseRepository:
    """Instantiate Neon PostgreSQL (SQLAlchemy) or SQLite repository cleanly."""
    if db_path_override is not None:
        return SQLiteRepository(db_path_override)

    if settings.is_postgres:
        if not HAS_SQLALCHEMY:
            raise DatabaseConnectionError(
                "Neon PostgreSQL requires SQLAlchemy and psycopg. Install backend/requirements.txt."
            )
        return SQLAlchemyRepository(settings)

    if HAS_SQLALCHEMY:
        return SQLAlchemyRepository(settings)
    return SQLiteRepository(settings.sqlite_path)
