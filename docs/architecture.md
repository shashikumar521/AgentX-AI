# AgentX AI Architecture

## 1. High-Level System Overview

AgentX AI separates presentation, orchestration, tool execution, and persistence into clean layers:

```text
React + TypeScript UI (src/)
   │
   │ HTTP / SSE (/api/agent/chat, /api/agent/chat/stream, /api/executions, /api/tools/*)
   ▼
FastAPI Backend (backend/app/main.py)
   ├── Routes (routes/agent_routes.py, tool_routes.py, execution_routes.py, health.py, conversations.py)
   ├── Services (services/chat_service.py, execution_service.py)
   ├── Autonomous Agent (agents/agent.py, graph.py, state.py, prompts.py)
   │      └── LangGraph StateGraph (agent ◀──▶ tools) + Groq LLM (ChatGroq)
   ├── Real Tools (tools/web_search.py, calculator.py, python_executor.py)
   └── Persistence Layer (database/connection.py, repository.py, models/execution.py)
          ├── PostgreSQL via SQLAlchemy ORM (when DATABASE_URL is configured)
          └── Local Development SQLite mode (automatic fallback when DB credentials are absent)
```

---

## 2. LangGraph Agent Orchestration

The agent core (`backend/app/agents/graph.py` and `agent.py`) compiles a two-node `StateGraph` using `langgraph.graph.StateGraph`:

1. **`agent` node:** Invokes `ChatGroq` bound with the enabled LangChain tools (`web_search`, `calculator`, `python_sandbox`). Emits an `AGENT_DECISION` trace event summarizing either direct response synthesis or selected tool calls—never exposing raw chain-of-thought.
2. **Conditional edge (`_route_after_agent`):**
   - Routes to `tools` when the LLM emits tool calls and `iterations < max_iterations`.
   - Routes to `END` when the LLM returns a final natural-language answer or reaches the iteration cap.
3. **`tools` node:** Executes each requested tool sequentially, records execution duration, captures structured inputs/outputs into `tool_execution_logs`, and returns a `ToolMessage` back to the `agent` node so the LLM can decide whether another tool call is needed (multi-step reasoning) or formulate the final response.

---

## 3. Tool Design & Safety Boundaries

| Tool | Module | Mechanism | Failure & Safety Controls |
| :--- | :--- | :--- | :--- |
| **Web Search** (`web_search`) | `backend/app/tools/web_search.py` | Tavily Search API (`tavily-python` with `urllib` fallback) | Rejects missing/placeholder keys cleanly; handles empty result arrays; surfaces upstream HTTP/network errors without crashing the agent loop. |
| **Calculator** (`calculator`) | `backend/app/tools/calculator.py` | Python `ast` parser & deterministic evaluator | Never uses `eval()`; supports `+`, `-`, `*`, `/`, `//`, `%`, `**`, `^`, parentheses, percentages (`5% of X`), and square roots (`sqrt()`, `√`); rejects arbitrary calls, division by zero, and negative roots. |
| **Python Executor** (`python_sandbox`) | `backend/app/tools/python_executor.py` | Restricted `python3 -I` child process (or optional Docker container) | Never executes user code inside the FastAPI process. In subprocess mode, enforces AST import/builtin allowlists, empty environment variables, `resource` limits, disabled `socket.socket`, and timeouts. *Note: subprocess mode is a restricted child-process executor, not a VM-grade container.* |

---

## 4. Persistence Schema (4 Tables)

Defined in `backend/app/models/execution.py` and `backend/app/database/connection.py`:

1. **`conversations`**: `id`, `title`, `created_at`, `updated_at`
2. **`messages`**: `id`, `conversation_id`, `role`, `content`, `tool_calls_json`, `sources_json`, `timestamp`, `duration_sec`, `created_order`
3. **`executions`**: `id`, `conversation_id`, `user_request`, `final_response`, `tools_used`, `tool_calls_count`, `events_json`, `status`, `error_message`, `created_at`, `duration_ms`
4. **`tool_execution_logs`**: `id`, `execution_id`, `step_order`, `tool_name`, `tool_input_json`, `tool_output_json`, `status`, `duration_ms`, `error_message`, `created_at`

When `DATABASE_URL` points to PostgreSQL, `create_repository()` initializes `SQLAlchemyRepository` with `pool_pre_ping=True`. When no PostgreSQL URL is configured, it runs cleanly in `Local Development (SQLite)` mode so independent development and tool testing work out of the box without pretending local data is remote production storage.

---

## 5. Error Handling & Logging

- `backend/app/core/errors.py` defines domain exceptions (`DatabaseConnectionError`, `AgentConfigurationError`, `AgentUpstreamError`) and `sanitize_error_message()` to strip API keys (`gsk_*`, `tvly-*`), bearer tokens, and `postgresql://` connection credentials from any client-facing payload.
- `backend/app/core/logging.py` installs a secret-redacting log filter on `agentx` loggers.
- Individual tool errors (`CalculationError`, `WebSearchError`, `SandboxUnavailableError`, runtime tracebacks, or timeouts) are logged in `tool_execution_logs` and returned to the agent loop so the agent can recover or explain the failure gracefully.
