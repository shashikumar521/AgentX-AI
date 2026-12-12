from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence

from ..core.config import Settings, get_settings
from ..core.logging import get_logger
from .graph import AgentXGraphRunner, EventCallback

logger = get_logger("agent")


class AgentXAgent:
    """High-level LangGraph + Groq autonomous agent interface."""

    def __init__(
        self,
        settings: Optional[Settings] = None,
        llm_override: Any = None,
        tools_override: Optional[Sequence[Any]] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.runner = AgentXGraphRunner(
            settings=self.settings,
            llm_override=llm_override,
            tools_override=tools_override,
        )

    def execute(
        self,
        *,
        user_message: str,
        history_messages: Optional[List[Dict[str, Any]]] = None,
        tools_enabled: Optional[Dict[str, bool]] = None,
        max_iterations: Optional[int] = None,
        on_event: Optional[EventCallback] = None,
    ) -> Dict[str, Any]:
        logger.info("Executing agent task (max_iterations=%s)", max_iterations or self.settings.max_agent_iterations)
        return self.runner.run(
            user_message=user_message,
            history_messages=history_messages,
            tools_enabled=tools_enabled,
            max_iterations=max_iterations,
            on_event=on_event,
        )


def create_agent(
    settings: Optional[Settings] = None,
    llm_override: Any = None,
    tools_override: Optional[Sequence[Any]] = None,
) -> AgentXAgent:
    return AgentXAgent(
        settings=settings,
        llm_override=llm_override,
        tools_override=tools_override,
    )
