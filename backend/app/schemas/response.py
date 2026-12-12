from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ExecutionEventSchema(BaseModel):
    id: str
    event_type: str
    tool_name: Optional[str] = None
    stepLabel: str
    title: str
    summary: str
    status: Literal["Completed", "Running", "Failed"]
    durationLabel: str
    duration_ms: Optional[int] = None
    timestamp: str
    detailLabel: Optional[str] = None
    payload: Optional[Any] = None


class ToolExecutionLogSchema(BaseModel):
    id: str
    executionId: str
    stepOrder: int
    toolName: str
    toolInput: Any
    toolOutput: Any
    status: str
    durationMs: int
    errorMessage: Optional[str] = None
    createdAt: str


class ToolCallSummarySchema(BaseModel):
    tool: Literal["web_search", "calculator", "python_sandbox"]
    durationSec: float


class GroundingSourceSchema(BaseModel):
    title: str
    url: str
    website: Optional[str] = None


class MessageSchema(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    timestamp: str
    durationSec: Optional[float] = None
    toolCalls: List[ToolCallSummarySchema] = Field(default_factory=list)
    sources: List[GroundingSourceSchema] = Field(default_factory=list)


class ConversationSchema(BaseModel):
    id: str
    title: str
    time: str
    createdAt: str
    updatedAt: str
    messages: List[MessageSchema] = Field(default_factory=list)
    activitySteps: List[ExecutionEventSchema] = Field(default_factory=list)
    activityDurationSec: float = 0.0


class ExecutionRecordSchema(BaseModel):
    id: str
    conversationId: str
    task: str
    finalResponse: Optional[str] = None
    tools: str
    calls: int
    status: Literal["Successful", "Failed", "Running"]
    datetime: str
    duration: str
    durationMs: int
    errorMessage: Optional[str] = None
    events: List[ExecutionEventSchema] = Field(default_factory=list)
    toolLogs: List[ToolExecutionLogSchema] = Field(default_factory=list)
    payload: Dict[str, Any] = Field(default_factory=dict)


class HealthResponseSchema(BaseModel):
    status: Literal["online", "degraded", "offline"]
    modelProvider: str
    modelName: str
    modelConfigured: bool
    databaseProvider: str
    databaseConnected: bool
    services: Dict[str, Dict[str, Any]]
    availableTools: int
    completedTasks: int
    failedTasks: int
    totalExecutions: int
    configWarnings: List[str] = Field(default_factory=list)


class AgentStatusResponseSchema(BaseModel):
    ready: bool
    orchestrator: str
    modelProvider: str
    modelName: str
    modelConfigured: bool
    databaseProvider: str
    databaseConnected: bool
    activeTools: List[str]
    totalExecutions: int
    completedTasks: int
    failedTasks: int
