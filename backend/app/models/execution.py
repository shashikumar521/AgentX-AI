from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class ConversationRecord:
    id: str
    title: str
    created_at: str
    updated_at: str


@dataclass
class MessageRecord:
    id: str
    conversation_id: str
    role: str
    content: str
    tool_calls: List[Dict[str, Any]] = field(default_factory=list)
    sources: List[Dict[str, Any]] = field(default_factory=list)
    timestamp: str = ""
    duration_sec: Optional[float] = None
    created_order: int = 0


@dataclass
class ToolExecutionLogRecord:
    id: str
    execution_id: str
    step_order: int
    tool_name: str
    tool_input: Any
    tool_output: Any
    status: str
    duration_ms: int
    error_message: Optional[str]
    created_at: str


@dataclass
class ExecutionRecordModel:
    id: str
    conversation_id: str
    user_request: str
    final_response: Optional[str]
    tools_used: str
    tool_calls_count: int
    events: List[Dict[str, Any]]
    status: str
    created_at: str
    duration_ms: int
    error_message: Optional[str] = None
    tool_logs: List[ToolExecutionLogRecord] = field(default_factory=list)


try:
    from sqlalchemy import Float, ForeignKey, Integer, String, Text
    from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

    HAS_SQLALCHEMY = True

    class Base(DeclarativeBase):
        pass

    class ConversationORM(Base):
        __tablename__ = "conversations"

        id: Mapped[str] = mapped_column(String(128), primary_key=True)
        title: Mapped[str] = mapped_column(String(255), nullable=False)
        created_at: Mapped[str] = mapped_column(String(64), nullable=False)
        updated_at: Mapped[str] = mapped_column(String(64), nullable=False)

        messages: Mapped[List["MessageORM"]] = relationship(
            back_populates="conversation",
            cascade="all, delete-orphan",
            order_by="MessageORM.created_order",
        )

    class MessageORM(Base):
        __tablename__ = "messages"

        id: Mapped[str] = mapped_column(String(128), primary_key=True)
        conversation_id: Mapped[str] = mapped_column(
            String(128), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True
        )
        role: Mapped[str] = mapped_column(String(32), nullable=False)
        content: Mapped[str] = mapped_column(Text, nullable=False)
        tool_calls_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
        sources_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
        timestamp: Mapped[str] = mapped_column(String(32), nullable=False)
        duration_sec: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
        created_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

        conversation: Mapped["ConversationORM"] = relationship(back_populates="messages")

    class ExecutionORM(Base):
        __tablename__ = "executions"

        id: Mapped[str] = mapped_column(String(128), primary_key=True)
        conversation_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
        user_request: Mapped[str] = mapped_column(Text, nullable=False)
        final_response: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
        tools_used: Mapped[str] = mapped_column(String(255), nullable=False, default="direct_llm")
        tool_calls_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
        events_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
        status: Mapped[str] = mapped_column(String(32), nullable=False)
        error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
        created_at: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
        duration_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

        tool_logs: Mapped[List["ToolExecutionLogORM"]] = relationship(
            back_populates="execution",
            cascade="all, delete-orphan",
            order_by="ToolExecutionLogORM.step_order",
        )

    class ToolExecutionLogORM(Base):
        __tablename__ = "tool_execution_logs"

        id: Mapped[str] = mapped_column(String(128), primary_key=True)
        execution_id: Mapped[str] = mapped_column(
            String(128), ForeignKey("executions.id", ondelete="CASCADE"), nullable=False, index=True
        )
        step_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
        tool_name: Mapped[str] = mapped_column(String(64), nullable=False)
        tool_input_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
        tool_output_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
        status: Mapped[str] = mapped_column(String(32), nullable=False)
        duration_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
        error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
        created_at: Mapped[str] = mapped_column(String(64), nullable=False)

        execution: Mapped["ExecutionORM"] = relationship(back_populates="tool_logs")

except ImportError:
    HAS_SQLALCHEMY = False
    Base = None  # type: ignore
    ConversationORM = None  # type: ignore
    MessageORM = None  # type: ignore
    ExecutionORM = None  # type: ignore
    ToolExecutionLogORM = None  # type: ignore
