from __future__ import annotations

import json
import sys
import types
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Dict, List

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def ensure_langchain_stubs_if_missing() -> None:
    """Install minimal LangChain/LangGraph compatible stubs only when packages are absent."""
    try:
        import langchain_core.messages  # noqa: F401
        import langgraph.graph  # noqa: F401
        return
    except ImportError:
        pass

    @dataclass
    class _BaseMsg:
        content: Any = ""
        tool_calls: List[Dict[str, Any]] | None = None
        tool_call_id: str | None = None
        name: str | None = None

    class AIMessage(_BaseMsg):
        pass

    class HumanMessage(_BaseMsg):
        pass

    class SystemMessage(_BaseMsg):
        pass

    class ToolMessage(_BaseMsg):
        pass

    lc_mod = types.ModuleType("langchain_core")
    lc_msgs = types.ModuleType("langchain_core.messages")
    lc_msgs.AIMessage = AIMessage
    lc_msgs.HumanMessage = HumanMessage
    lc_msgs.SystemMessage = SystemMessage
    lc_msgs.ToolMessage = ToolMessage
    lc_msgs.AnyMessage = _BaseMsg

    class _SimpleTool:
        def __init__(self, name: str, fn: Callable[..., Any]) -> None:
            self.name = name
            self._fn = fn

        def invoke(self, args: Dict[str, Any]) -> Any:
            return self._fn(**args)

    lc_tools = types.ModuleType("langchain_core.tools")

    def tool_decorator(name: str):
        def wrapper(fn: Callable[..., Any]):
            return _SimpleTool(name, fn)

        return wrapper

    lc_tools.tool = tool_decorator

    START = "__start__"
    END = "__end__"

    class _CompiledGraph:
        def __init__(
            self,
            nodes: Dict[str, Callable[[Dict[str, Any]], Dict[str, Any]]],
            edges: Dict[str, str],
            cond_edges: Dict[str, tuple[Callable[[Dict[str, Any]], str], Dict[str, str]]],
        ) -> None:
            self.nodes = nodes
            self.edges = edges
            self.cond_edges = cond_edges

        def invoke(self, initial_state: Dict[str, Any]) -> Dict[str, Any]:
            state = dict(initial_state)
            state["messages"] = list(state.get("messages") or [])
            current = self.edges[START]
            while current != END:
                update = self.nodes[current](state)
                for k, v in update.items():
                    if k == "messages":
                        state["messages"] = state["messages"] + list(v)
                    else:
                        state[k] = v
                if current in self.cond_edges:
                    router, mapping = self.cond_edges[current]
                    branch = router(state)
                    current = mapping[branch]
                else:
                    current = self.edges.get(current, END)
            return state

    class StateGraph:
        def __init__(self, _state_cls: Any) -> None:
            self.nodes: Dict[str, Callable[[Dict[str, Any]], Dict[str, Any]]] = {}
            self.edges: Dict[str, str] = {}
            self.cond_edges: Dict[str, tuple[Callable[[Dict[str, Any]], str], Dict[str, str]]] = {}

        def add_node(self, name: str, fn: Callable[[Dict[str, Any]], Dict[str, Any]]) -> None:
            self.nodes[name] = fn

        def add_edge(self, src: str, dst: str) -> None:
            self.edges[src] = dst

        def add_conditional_edges(
            self, src: str, router: Callable[[Dict[str, Any]], str], mapping: Dict[str, str]
        ) -> None:
            self.cond_edges[src] = (router, mapping)

        def compile(self) -> _CompiledGraph:
            return _CompiledGraph(self.nodes, self.edges, self.cond_edges)

    lg_mod = types.ModuleType("langgraph")
    lg_graph = types.ModuleType("langgraph.graph")
    lg_graph.START = START
    lg_graph.END = END
    lg_graph.StateGraph = StateGraph

    lg_msg = types.ModuleType("langgraph.graph.message")
    lg_msg.add_messages = lambda left, right: (left or []) + (right or [])

    sys.modules["langchain_core"] = lc_mod
    sys.modules["langchain_core.messages"] = lc_msgs
    sys.modules["langchain_core.tools"] = lc_tools
    sys.modules["langgraph"] = lg_mod
    sys.modules["langgraph.graph"] = lg_graph
    sys.modules["langgraph.graph.message"] = lg_msg


class FakeHTTPResponse:
    def __init__(self, payload: Dict[str, Any]) -> None:
        self._body = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False
