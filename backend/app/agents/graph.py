from __future__ import annotations

import json
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional, Sequence

from ..core.config import Settings, get_settings
from ..core.errors import AgentConfigurationError, AgentUpstreamError, sanitize_error_message
from ..tools.calculator import CalculationError, get_calculator_tool
from ..tools.python_executor import SandboxUnavailableError, get_python_executor_tool
from ..tools.web_search import WebSearchError, get_web_search_tool
from .prompts import AGENT_SYSTEM_PROMPT
from .state import AgentState

EventCallback = Callable[[Dict[str, Any]], None]


def _now_clock() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _make_event(
    *,
    event_type: str,
    step_num: int,
    title: str,
    summary: str,
    status: str,
    duration_label: str,
    tool_name: Optional[str] = None,
    duration_ms: Optional[int] = None,
    detail_label: Optional[str] = None,
    payload: Any = None,
) -> Dict[str, Any]:
    return {
        "id": f"evt-{uuid.uuid4().hex[:10]}",
        "event_type": event_type,
        "tool_name": tool_name,
        "stepLabel": f"STEP {step_num}",
        "title": title,
        "summary": summary,
        "status": status,
        "durationLabel": duration_label,
        "duration_ms": duration_ms,
        "timestamp": _now_clock(),
        "detailLabel": detail_label,
        "payload": payload,
    }


def _safe_preview(data: Any, max_len: int = 800) -> Any:
    if data is None:
        return None
    if isinstance(data, (dict, list)):
        text = json.dumps(data, ensure_ascii=False)
        if len(text) <= max_len:
            return data
        return text[:max_len] + "..."
    text = str(data)
    return text if len(text) <= max_len else text[:max_len] + "..."


class AgentXGraphRunner:
    """LangGraph-based autonomous tool-calling agent backed by Groq LLM."""

    def __init__(
        self,
        settings: Optional[Settings] = None,
        llm_override: Any = None,
        tools_override: Optional[Sequence[Any]] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.llm_override = llm_override
        self.tools_override = list(tools_override) if tools_override is not None else None

    def _build_tools(self, tools_enabled: Dict[str, bool]) -> List[Any]:
        if self.tools_override is not None:
            return self.tools_override

        tools: List[Any] = []
        if tools_enabled.get("web_search", True):
            tools.append(get_web_search_tool(self.settings))
        if tools_enabled.get("calculator", True):
            tools.append(get_calculator_tool())
        if tools_enabled.get("python_sandbox", True):
            tools.append(get_python_executor_tool(self.settings))
        return tools

    def _build_llm(self, tools: List[Any]) -> Any:
        if self.llm_override is not None:
            return (
                self.llm_override.bind_tools(tools)
                if tools and hasattr(self.llm_override, "bind_tools")
                else self.llm_override
            )

        if not self.settings.groq_configured:
            raise AgentConfigurationError(
                "GROQ_API_KEY is not configured. Add your Groq API key to the backend .env file."
            )

        from langchain_groq import ChatGroq  # type: ignore

        llm = ChatGroq(
            api_key=self.settings.groq_api_key,
            model=self.settings.groq_model,
            temperature=0.1,
            timeout=30.0,
            max_retries=1,
        )
        return llm.bind_tools(tools) if tools else llm

    def run(
        self,
        *,
        user_message: str,
        history: Optional[List[Dict[str, str]]] = None,
        tools_enabled: Optional[Dict[str, bool]] = None,
        max_iterations: Optional[int] = None,
        on_event: Optional[EventCallback] = None,
    ) -> Dict[str, Any]:
        from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
        from langgraph.graph import END, START, StateGraph

        enabled = tools_enabled or {"web_search": True, "calculator": True, "python_sandbox": True}
        max_iter = max(1, min(25, max_iterations or self.settings.max_agent_iterations))

        tools = self._build_tools(enabled)
        tools_by_name = {t.name: t for t in tools}
        llm_with_tools = self._build_llm(tools)

        events: List[Dict[str, Any]] = []
        tool_call_summaries: List[Dict[str, Any]] = []
        tool_logs: List[Dict[str, Any]] = []
        collected_sources: List[Dict[str, Any]] = []
        step_counter = 1
        tool_step_order = 1

        def emit(event: Dict[str, Any]) -> None:
            events.append(event)
            if on_event:
                on_event(event)

        emit(
            _make_event(
                event_type="REQUEST_RECEIVED",
                step_num=step_counter,
                title="REQUEST RECEIVED",
                summary="Agent received the user's task.",
                status="Completed",
                duration_label="Completed",
                payload={"task": _safe_preview(user_message, 300)},
            )
        )
        step_counter += 1

        def agent_node(state: AgentState) -> Dict[str, Any]:
            nonlocal step_counter
            iteration = state.get("iteration", 0) + 1
            try:
                response = llm_with_tools.invoke(state["messages"])
            except Exception as exc:
                msg = str(exc)
                lower = msg.lower()
                if "401" in msg or "invalid api key" in lower or "authentication" in lower:
                    raise AgentConfigurationError("Groq API key is invalid or unauthorized.") from exc
                if "429" in msg or "rate limit" in lower:
                    raise AgentUpstreamError("Groq API rate limit exceeded. Please wait and retry.") from exc
                if "timeout" in lower or "timed out" in lower:
                    raise AgentUpstreamError("Groq LLM request timed out. Please retry.") from exc
                raise AgentUpstreamError(
                    f"Groq LLM service unavailable: {sanitize_error_message(msg[:200])}"
                ) from exc

            tool_calls = getattr(response, "tool_calls", None) or []
            if not tool_calls:
                emit(
                    _make_event(
                        event_type="AGENT_DECISION",
                        step_num=step_counter,
                        title="AGENT DECISION",
                        summary="Agent determined no further tool calls are needed.",
                        status="Completed",
                        duration_label="Completed",
                    )
                )
                step_counter += 1
                return {"messages": [response], "iteration": iteration}

            if iteration >= state.get("max_iterations", max_iter):
                emit(
                    _make_event(
                        event_type="AGENT_DECISION",
                        step_num=step_counter,
                        title="ITERATION LIMIT REACHED",
                        summary=f"Stopped tool loop at max_iterations={max_iter}.",
                        status="Completed",
                        duration_label="Completed",
                    )
                )
                step_counter += 1
                final_msg = AIMessage(
                    content=(
                        response.content
                        or "Maximum agent execution steps reached. Here is the summary based on completed tool outputs."
                    )
                )
                return {"messages": [final_msg], "iteration": iteration}

            return {"messages": [response], "iteration": iteration}

        def tools_node(state: AgentState) -> Dict[str, Any]:
            nonlocal step_counter, tool_step_order
            last_msg = state["messages"][-1]
            tool_calls = getattr(last_msg, "tool_calls", None) or []
            tool_messages: List[ToolMessage] = []
            used = list(state.get("tools_used", []))

            for tc in tool_calls:
                tool_name = str(tc.get("name", ""))
                tool_args = tc.get("args") or {}
                tool_call_id = str(tc.get("id") or uuid.uuid4().hex[:8])

                emit(
                    _make_event(
                        event_type="TOOL_SELECTED",
                        step_num=step_counter,
                        tool_name=tool_name,
                        title="TOOL SELECTED",
                        summary=f"Selected {tool_name} tool.",
                        status="Completed",
                        duration_label="Completed",
                        payload={"tool": tool_name, "input": _safe_preview(tool_args)},
                    )
                )
                step_counter += 1

                emit(
                    _make_event(
                        event_type="TOOL_STARTED",
                        step_num=step_counter,
                        tool_name=tool_name,
                        title=f"{tool_name.upper()} RUNNING",
                        summary=f"Executing {tool_name}...",
                        status="Running",
                        duration_label="Running",
                        payload=_safe_preview(tool_args),
                    )
                )

                tool_obj = tools_by_name.get(tool_name)
                t0 = time.perf_counter()
                if tool_obj is None:
                    err_text = f"Tool '{tool_name}' is disabled or unavailable."
                    emit(
                        _make_event(
                            event_type="TOOL_FAILED",
                            step_num=step_counter,
                            tool_name=tool_name,
                            title="TOOL FAILED",
                            summary=err_text,
                            status="Failed",
                            duration_label="Failed",
                            payload={"error": err_text},
                        )
                    )
                    tool_logs.append(
                        {
                            "step_order": tool_step_order,
                            "tool_name": tool_name,
                            "tool_input": tool_args,
                            "tool_output": {},
                            "status": "Failed",
                            "duration_ms": 0,
                            "error_message": err_text,
                            "created_at": _now_iso(),
                        }
                    )
                    tool_step_order += 1
                    step_counter += 1
                    tool_messages.append(ToolMessage(content=err_text, tool_call_id=tool_call_id, name=tool_name))
                    continue

                try:
                    raw_result = tool_obj.invoke(tool_args)
                    dur_ms = int(round((time.perf_counter() - t0) * 1000))
                    dur_sec = round(max(0.01, dur_ms / 1000.0), 2)
                    used.append(tool_name)
                    tool_call_summaries.append({"tool": tool_name, "durationSec": dur_sec})

                    parsed_payload: Any = raw_result
                    if isinstance(raw_result, str):
                        try:
                            parsed_payload = json.loads(raw_result)
                        except json.JSONDecodeError:
                            parsed_payload = raw_result

                    if tool_name == "web_search" and isinstance(parsed_payload, dict):
                        for item in parsed_payload.get("results") or []:
                            url = item.get("source_url")
                            if url and not any(s["url"] == url for s in collected_sources):
                                collected_sources.append(
                                    {
                                        "title": item.get("source_title") or url,
                                        "url": url,
                                        "website": item.get("website_name"),
                                    }
                                )

                    tool_status = "Completed"
                    tool_err: Optional[str] = None
                    if tool_name == "python_sandbox" and isinstance(parsed_payload, dict):
                        if parsed_payload.get("status") in ("Failed", "Timeout"):
                            tool_status = parsed_payload["status"]
                            tool_err = parsed_payload.get("stderr") or None

                    tool_logs.append(
                        {
                            "step_order": tool_step_order,
                            "tool_name": tool_name,
                            "tool_input": tool_args,
                            "tool_output": parsed_payload,
                            "status": tool_status,
                            "duration_ms": dur_ms,
                            "error_message": tool_err,
                            "created_at": _now_iso(),
                        }
                    )
                    tool_step_order += 1

                    is_tool_failure = tool_status in ("Failed", "Timeout")
                    emit(
                        _make_event(
                            event_type="TOOL_FAILED" if is_tool_failure else "TOOL_COMPLETED",
                            step_num=step_counter,
                            tool_name=tool_name,
                            title=f"{tool_name.upper()} {tool_status.upper()}",
                            summary=(tool_err[:220] if is_tool_failure and tool_err else f"{tool_name} finished in {dur_sec:.2f}s."),
                            status="Failed" if is_tool_failure else "Completed",
                            duration_label=tool_status if is_tool_failure else f"{dur_sec:.2f}s",
                            duration_ms=dur_ms,
                            detail_label="Error" if is_tool_failure else "Input & Output",
                            payload={"input": _safe_preview(tool_args), "output": _safe_preview(parsed_payload)},
                        )
                    )
                    step_counter += 1
                    tool_messages.append(
                        ToolMessage(
                            content=raw_result if isinstance(raw_result, str) else json.dumps(raw_result),
                            tool_call_id=tool_call_id,
                            name=tool_name,
                        )
                    )
                except (WebSearchError, CalculationError, SandboxUnavailableError, Exception) as exc:
                    dur_ms = int(round((time.perf_counter() - t0) * 1000))
                    clean_err = sanitize_error_message(str(exc))
                    err_text = f"{tool_name} failed: {clean_err}"
                    used.append(tool_name)
                    tool_logs.append(
                        {
                            "step_order": tool_step_order,
                            "tool_name": tool_name,
                            "tool_input": tool_args,
                            "tool_output": {},
                            "status": "Failed",
                            "duration_ms": dur_ms,
                            "error_message": clean_err,
                            "created_at": _now_iso(),
                        }
                    )
                    tool_step_order += 1
                    emit(
                        _make_event(
                            event_type="TOOL_FAILED",
                            step_num=step_counter,
                            tool_name=tool_name,
                            title="TOOL EXECUTION FAILED",
                            summary=clean_err[:220],
                            status="Failed",
                            duration_label="Failed",
                            duration_ms=dur_ms,
                            detail_label="Error",
                            payload={"input": _safe_preview(tool_args), "error": clean_err},
                        )
                    )
                    step_counter += 1
                    tool_messages.append(ToolMessage(content=err_text, tool_call_id=tool_call_id, name=tool_name))

            return {"messages": tool_messages, "tools_used": used}

        def should_continue(state: AgentState) -> str:
            last_msg = state["messages"][-1]
            tool_calls = getattr(last_msg, "tool_calls", None) or []
            if tool_calls and state.get("iteration", 0) < state.get("max_iterations", max_iter):
                return "tools"
            return END

        graph = StateGraph(AgentState)
        graph.add_node("agent", agent_node)
        graph.add_node("tools", tools_node)
        graph.add_edge(START, "agent")
        graph.add_conditional_edges("agent", should_continue, {"tools": "tools", END: END})
        graph.add_edge("tools", "agent")
        compiled = graph.compile()

        lc_messages: List[Any] = [SystemMessage(content=AGENT_SYSTEM_PROMPT)]
        for h in (history or [])[-10:]:
            if h.get("role") == "user":
                lc_messages.append(HumanMessage(content=h["content"]))
            elif h.get("role") == "assistant":
                lc_messages.append(AIMessage(content=h["content"]))
        lc_messages.append(HumanMessage(content=user_message))

        run_t0 = time.perf_counter()
        final_state = compiled.invoke(
            {
                "messages": lc_messages,
                "events": events,
                "iteration": 0,
                "max_iterations": max_iter,
                "tools_used": [],
                "sources": [],
            }
        )
        total_ms = int(round((time.perf_counter() - run_t0) * 1000))

        final_ai_msg = final_state["messages"][-1]
        final_text = getattr(final_ai_msg, "content", "") or "Task completed."
        if isinstance(final_text, list):
            final_text = "\n".join(
                str(part.get("text", part)) if isinstance(part, dict) else str(part) for part in final_text
            )

        emit(
            _make_event(
                event_type="FINAL_RESPONSE",
                step_num=step_counter,
                title="FINAL RESPONSE",
                summary="Agent generated the final answer.",
                status="Completed",
                duration_label="Completed",
                duration_ms=total_ms,
            )
        )

        valid_summaries = [
            s for s in tool_call_summaries if s["tool"] in ("web_search", "calculator", "python_sandbox")
        ]

        return {
            "final_response": str(final_text).strip(),
            "events": events,
            "tool_logs": tool_logs,
            "tool_calls": valid_summaries,
            "tools_used": sorted(set(final_state.get("tools_used", []))),
            "sources": collected_sources,
            "duration_ms": total_ms,
        }
