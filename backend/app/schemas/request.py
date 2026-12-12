from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


class ToolsToggleSchema(BaseModel):
    web_search: bool = True
    calculator: bool = True
    python_sandbox: bool = True


class AgentRunSettingsSchema(BaseModel):
    toolsEnabled: ToolsToggleSchema = Field(default_factory=ToolsToggleSchema)
    maxExecutionSteps: int = Field(default=10, ge=1, le=25)
    toolTimeoutSeconds: int = Field(default=15, ge=5, le=60)
    errorHandling: Literal["retry", "fail"] = "retry"


class ChatRequest(BaseModel):
    conversation_id: Optional[str] = Field(default=None, max_length=128)
    message: str = Field(..., min_length=1, max_length=8000)
    settings: Optional[AgentRunSettingsSchema] = None

    @field_validator("message")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        return cleaned


class ConversationCreateRequest(BaseModel):
    title: str = Field(default="New Agent Session", min_length=1, max_length=120)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Conversation title cannot be empty.")
        return cleaned


class ConversationRenameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Conversation title cannot be empty.")
        return cleaned


class SearchToolRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    max_results: int = Field(default=5, ge=1, le=10)

    @field_validator("query")
    @classmethod
    def clean_query(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Search query cannot be empty.")
        return cleaned


class CalculateToolRequest(BaseModel):
    expression: str = Field(..., min_length=1, max_length=500)

    @field_validator("expression")
    @classmethod
    def clean_expression(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Expression cannot be empty.")
        return cleaned


class PythonToolRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=20000)
    timeoutSeconds: int = Field(default=15, ge=5, le=60)

    @field_validator("code")
    @classmethod
    def clean_code(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Python code cannot be empty.")
        return value
