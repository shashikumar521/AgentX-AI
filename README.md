# AgentX AI

**Think Beyond. Execute Smarter.**

AgentX AI is an autonomous tool-using AI agent web application built for internship evaluation and submitted at [github.com/shashikumar521/AgentX-AI](https://github.com/shashikumar521/AgentX-AI). Unlike a standard single-turn chatbot, AgentX AI orchestrates a **LangGraph `StateGraph`** backed by **Groq** tool-calling models to decide when tools are required, execute multi-step workflows across **Tavily Web Search**, a **safe AST Calculator**, and an **isolated Python Code Executor**, log every step transparently, and recover cleanly from tool errors.

---

## Project Objectives

- Demonstrate autonomous tool decision-making (answering ordinary questions directly vs. invoking tools only when needed).
- Support multi-step reasoning within a single execution (e.g., searching live data first and feeding retrieved figures into a calculator).
- Provide real, verifiable backend implementations for Web Search, Mathematical Evaluation, and Restricted Python Execution.
- Persist conversations, messages, executions, and granular `tool_execution_logs` using a PostgreSQL-compatible SQLAlchemy layer alongside a zero-setup local SQLite development mode.
- Expose transparent, user-readable execution traces in the preserved AgentX AI dark-navy React interface without leaking internal chain-of-thought or API secrets.

---

## Key Features

- **LangGraph + LangChain Autonomous Agent:** `StateGraph` (`agent` ↔ `tools`) powered by `ChatGroq` with configurable iteration caps and structured tool descriptions.
- **Three Real Tools:**
  1. **Web Search (`web_search`)** — Tavily Search API integration returning titles, website names, URLs, and snippets with empty-result and error handling.
  2. **Calculator (`calculator`)** — Deterministic Python `ast` parser supporting addition, subtraction, multiplication, division, percentages (`5% of 1000`), powers (`**`, `^`), square roots (`sqrt()`, `√`), and parentheses (never uses unrestricted `eval()`).
  3. **Python Code Executor (`python_sandbox`)** — Runs Python 3 programs outside the FastAPI process via a restricted `python3 -I` child process (AST import/builtin allowlist, empty environment, `resource` limits, disabled `socket.socket`, execution timeouts) or an optional Docker container. *Note: child-process mode is a restricted executor, not a full VM-grade OS container.*
- **Real-Time Trace & Persistence:** Streams live step events (`REQUEST_RECEIVED`, `AGENT_DECISION`, `TOOL_SELECTED`, `TOOL_STARTED`, `TOOL_COMPLETED`, `TOOL_FAILED`, `FINAL_RESPONSE`) via SSE and persists runs across 4 tables (`conversations`, `messages`, `executions`, `tool_execution_logs`).
- **Resilient Error Handling:** Gracefully handles missing/invalid Groq or Tavily keys, empty search results, invalid math or division by zero, Python runtime errors/timeouts, and database connection failures.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons, Markdown + Prism syntax highlighting
- **Backend:** Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy + `psycopg[binary]` (PostgreSQL-compatible) + SQLite local dev fallback
- **AI Orchestration & Tools:** LangChain, LangGraph (`StateGraph`), Groq API (`langchain-groq`), Tavily Search API (`tavily-python`), AST Calculator, Subprocess/Docker Python Executor
- **Testing:** Pytest / `unittest`

---

## Architecture Overview

See [docs/architecture.md](docs/architecture.md) for the complete architecture diagram, LangGraph loop, 4-table database schema, and tool safety boundaries.

```text
React Frontend (src/) ──HTTP/SSE──▶ FastAPI Routes (backend/app/routes/)
                                          │
                                          ▼
                               Chat & Execution Services
                                          │
                                          ▼
                         LangGraph StateGraph (agent ◀─▶ tools)
                           ├── Groq LLM (ChatGroq)
                           ├── web_search (Tavily API)
                           ├── calculator (Safe AST Parser)
                           └── python_sandbox (Restricted Child Process / Docker)
                                          │
                                          ▼
                      PostgreSQL (SQLAlchemy) / Local Dev (SQLite)
```

---

## Complete Folder Structure

```text
AgentX-AI/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                      # FastAPI entrypoint, CORS, middleware & routers
│   │   ├── agents/
│   │   │   ├── __init__.py
│   │   │   ├── agent.py                 # AgentXAgent wrapper & create_agent()
│   │   │   ├── graph.py                 # LangGraph StateGraph & tool execution loop
│   │   │   ├── prompts.py               # System instructions
│   │   │   └── state.py                 # AgentState TypedDict
│   │   ├── tools/
│   │   │   ├── __init__.py
│   │   │   ├── web_search.py            # Tavily Search API tool
│   │   │   ├── calculator.py            # Safe AST mathematical calculator
│   │   │   └── python_executor.py       # Restricted child-process / Docker Python executor
│   │   ├── routes/
│   │   │   ├── __init__.py
│   │   │   ├── agent_routes.py          # /api/agent/status, /api/agent/chat(/stream)
│   │   │   ├── tool_routes.py           # /api/tools, /api/tools/{search,calculate,python}
│   │   │   ├── execution_routes.py      # /api/executions, /api/executions/{id}
│   │   │   ├── conversations.py         # /api/conversations CRUD
│   │   │   └── health.py                # /api/health
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── request.py               # Pydantic v2 request validation models
│   │   │   └── response.py              # Pydantic v2 response contracts
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   └── execution.py             # SQLAlchemy ORM models (4 tables) & dataclasses
│   │   ├── database/
│   │   │   ├── __init__.py
│   │   │   ├── connection.py            # PostgreSQL / SQLite connection & schema setup
│   │   │   └── repository.py            # BaseRepository, SQLAlchemyRepository, SQLiteRepository
│   │   ├── services/
│   │   │   ├── chat_service.py          # Conversation & agent orchestration
│   │   │   └── execution_service.py     # Execution & tool_execution_logs persistence
│   │   └── core/
│   │       ├── __init__.py
│   │       ├── config.py                # Env loading, placeholder detection & URL normalization
│   │       ├── errors.py                # Domain exceptions & secret redaction
│   │       ├── logging.py               # Structured logging with secret-redacting filter
│   │       └── middleware.py            # Request size cap & JSON exception handlers
│   ├── sandbox/
│   │   └── Dockerfile                   # Optional non-root Alpine Python container image
│   ├── tests/
│   │   ├── __init__.py
│   │   ├── conftest.py                  # Shared test helpers & offline stubs
│   │   ├── test_calculator.py           # Calculator unit tests
│   │   ├── test_web_search.py           # Tavily web search unit tests (mocked HTTP)
│   │   ├── test_python_executor.py      # Restricted subprocess & timeout tests
│   │   ├── test_agent.py                # No-tool, single-tool, multi-step & recovery tests
│   │   └── test_api.py                  # FastAPI TestClient & live integration tests
│   ├── .env.example
│   └── requirements.txt
├── docs/
│   ├── architecture.md                  # System architecture & security boundaries
│   └── example-executions.md            # Verified outputs & illustrative agent traces
├── src/
│   ├── App.tsx                          # React Router shell & SSE streaming client
│   ├── index.css                        # Tailwind CSS v4 design tokens
│   ├── types.ts                         # Shared TypeScript interfaces
│   └── components/                      # Dashboard, Agent Workspace, Tools, History, Docs, Settings
├── server.ts                            # Port 3000 Vite/Express proxy gateway + local dev fallback
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Installation & Environment Configuration

### 1. Clone the Repository

```bash
git clone https://github.com/shashikumar521/AgentX-AI.git
cd AgentX-AI
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root (and optionally `backend/.env` if running FastAPI standalone):

```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
TAVILY_API_KEY=your_tavily_api_key
DATABASE_URL=your_postgresql_connection_string
FASTAPI_BACKEND_URL=http://localhost:8000
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

- **Local Development Mode:** If `DATABASE_URL` is omitted or left as the placeholder string, AgentX AI automatically uses local SQLite (`agentx.db`) so you can run and test locally without external database credentials. Local SQLite files are ignored by Git and should not be treated as shared persistent production storage.
- Never commit `.env` or real API credentials.

---

## Local Setup & Running the Application

### 1. Run the Python FastAPI Backend (Port 8000)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Run the React Frontend & Dev Gateway (Port 3000)

In a separate terminal at the repository root:

```bash
npm install
npm run dev
```

Open `http://localhost:3000` (or `http://localhost:5173` if running Vite directly). Requests to `/api/*` automatically forward to `FASTAPI_BACKEND_URL` when FastAPI is running.

---

## How to Execute Each Tool

1. **Web Search:** Send `POST /api/tools/search` with `{"query": "LangGraph latest release"}` or test directly in the **Tools** view.
2. **Calculator:** Send `POST /api/tools/calculate` with `{"expression": "sqrt(144) + 5% of 1000"}` (`62`) or use the Calculator card in **Tools**.
3. **Python Code Executor:** Send `POST /api/tools/python` with `{"code": "print([2, 3, 5, 7])"}` or run snippets in the Python Editor card in **Tools**.

---

## API Documentation

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service readiness (Groq, Tavily, Python Executor, Database) and task counts |
| `GET` | `/api/agent/status` | LangGraph orchestrator readiness, active tools, and model configuration |
| `POST` | `/api/agent/chat` | Run the autonomous LangGraph agent synchronously |
| `POST` | `/api/agent/chat/stream` | Stream real-time execution trace events via Server-Sent Events (SSE) |
| `GET` | `/api/executions` | List execution runs with `tool_execution_logs` and errors |
| `GET` | `/api/executions/{execution_id}` | Inspect a single execution record and all step logs |
| `DELETE` | `/api/executions/{execution_id}` | Delete an execution record |
| `GET` | `/api/tools` | List tools and current availability status |
| `POST` | `/api/tools/search` | Execute Tavily web search directly |
| `POST` | `/api/tools/calculate` | Evaluate mathematical expression via AST parser |
| `POST` | `/api/tools/python` | Execute Python code in the restricted subprocess/Docker executor |
| `GET` / `POST` | `/api/conversations` | List or create conversations |
| `GET` / `PATCH` / `DELETE` | `/api/conversations/{id}` | Retrieve, rename, or delete a conversation |

---

## Testing Instructions

### Run Backend Tests with Pytest (Recommended After Installing `backend/requirements.txt`)

```bash
pytest backend/tests -v
```

### Run Core Unit & Agent Suite with Python Standard Library (`unittest`)

```bash
python3 -m unittest discover -s backend/tests -v
```

Verified result in this workspace (minimal container without `fastapi`/`sqlalchemy`/`httpx` installed):
- **26 tests discovered** across `test_calculator.py`, `test_web_search.py`, `test_python_executor.py`, `test_agent.py`, and `test_api.py`.
- **21 tests passed** (Calculator addition/multiplication/percentages/powers/square roots/division-by-zero/invalid syntax, mocked Tavily search results/empty results/API errors, real restricted subprocess Python execution/runtime error capture/security import blocking/timeout handling, Test A no-tool conversational response, Test B calculator tool selection, multi-step India population + 5% calculation, tool failure recovery, SQLite persistence & `tool_execution_logs`, placeholder config & secret redaction).
- **5 tests skipped cleanly** (`TestSQLAlchemyPersistence`, 3 `TestFastAPIEndpoints` tests, and `TestLiveIntegration`, which activate automatically once `backend/requirements.txt` and live API keys are present).

### Frontend Typecheck & Build

```bash
npm run lint
npm run build
```

---

## Example Executions & Error Handling

See [docs/example-executions.md](docs/example-executions.md) for:
- Verified tool and validation outputs (`sqrt(144) + 5% of 1000`, division by zero, restricted `import os` blocking).
- Illustrative traces for **No-Tool Conversation** (`"What is artificial intelligence?"`), **Single-Tool Selection** (`"What is 1250 multiplied by 48?"`), **Multi-Step Execution** (`"Search for India's latest population estimate and calculate 5% of that population."`), and **Graceful Error Recovery**.

---

## Screenshots / UI Views Overview

The preserved Stitch dark-navy UI includes six integrated views accessible from the sidebar:
- **Dashboard (`/`):** Real-time system metrics from `/api/health`, multi-step launcher, and 5-card service connectivity matrix.
- **AI Agent (`/agent`):** Multi-turn chat interface with GFM Markdown + syntax highlighting, cited sources, and live **Agent Activity** execution trace sidebar.
- **Tools (`/tools`):** Dedicated interactive consoles for Web Search, Safe Calculator, and Restricted Python Executor.
- **Execution History (`/history`):** Filterable execution audit table with inline `tool_execution_logs`, error banners, and inspector modal.
- **Documentation (`/docs`):** Visual LangGraph flow diagram, tool overview, and API endpoint list.
- **Settings (`/settings`):** Agent step/timeout limits, tool toggles, and read-only server/database status (no API secrets exposed in browser).
