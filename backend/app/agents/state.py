from __future__ import annotations

from typing import Annotated, Any, Dict, List, TypedDict

try:
    from langchain_core.messages import AnyMessage
    from langgraph.graph.message import add_messages
except ImportError:
    AnyMessage = Any  # type: ignore

    def add_messages(left: List[Any], right: List[Any]) -> List[Any]:  # type: ignore
        return (left or []) + (right or [])


class AgentState(TypedDict):
    messages: Annotated[List[AnyMessage], add_messages]
    events: List[Dict[str, Any]]
    iteration: int
    max_iterations: int
    tools_used: List[str]
    sources: List[Dict[str, Any]]
