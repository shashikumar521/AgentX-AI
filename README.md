# AgentX AI

**Think Beyond. Execute Smarter.**

**Repository:** [https://github.com/shashikumar521/AgentX-AI](https://github.com/shashikumar521/AgentX-AI)  
**Topics:** `langchain` · `langgraph` · `ai-agent` · `generative-ai` · `groq` · `tavily` · `fastapi` · `react` · `typescript` · `python`

AgentX AI is an autonomous tool-using AI agent web application built for internship evaluation. Unlike a standard chatbot that guesses answers in a single pass, AgentX AI orchestrates a **LangGraph `StateGraph`** backed by **Groq** tool-calling models (`ChatGroq`) to decide when tools are necessary, chain multi-step executions across **Tavily Web Search**, a **safe AST Calculator**, and a **restricted Python Code Executor**, log every step transparently, and handle tool errors gracefully.

---

## Documentation Index

- **[System & Project Requirements](docs/requirements.md)** — Hardware, software, backend/frontend packages, environment variables, functional & non-functional requirements, and system limitations.
- **[Architecture Guide](docs/architecture.md)** — LangGraph execution loop, tool safety boundaries, 4-table database schema, and error handling design.
- **[Execution Examples & Traces](docs/example-executions.md)** — Verified tool outputs alongside clearly labeled illustrative multi-step agent traces.
- **[Screenshots Directory](docs/screenshots/README.md)** — Guide for organizing captured UI screenshots across all six views.

---

## Project Objectives

- Demonstrate autonomous decision-making: respond directly to ordinary conceptual questions and invoke external tools only when required.
- Execute multi-step reasoning within a single run (e.g., searching live data first, then computing derived results via calculator).
- Provide real backend implementations for Web Search, Mathematical Evaluation, and Restricted Python Execution.
- Persist conversations, messages, executions, and `tool_execution_logs` in a PostgreSQL-compatible database layer with automatic local SQLite fallback for development.
- Present clear, non-chain-of-thought execution traces inside the preserved dark-navy AgentX AI interface.

---

## Key Features

- **Autonomous LangGraph Orchestration:** Compiled `StateGraph` (`agent` ↔ `tools`) powered by Groq tool-calling models with configurable step limits.
- **Three Real Tools:**
  1. **Web Search (`web_search`)** — Tavily Search API integration returning titles, website names, `http(s)` URLs, and snippets with empty-result and error handling.
  2. **Calculator (`calculator`)** — Safe Python `ast` math evaluator supporting arithmetic, percentages (`5% of 1000`), powers (`**`, `^`), square roots (`sqrt()`, `√`), and parentheses (never uses `eval()`).
  3. **Python Code Executor (`python_sandbox`)** — Executes Python 3 programs outside the FastAPI process via a restricted `python3 -I` child process (AST import/builtin restrictions, empty environment, POSIX `resource` limits, disabled `socket.socket`, and timeouts) or optional Docker container.
- **Real-Time Trace Streaming & Audit Logs:** Streams live step events (`REQUEST_RECEIVED`, `AGENT_DECISION`, `TOOL_SELECTED`, `TOOL_STARTED`, `TOOL_COMPLETED`, `TOOL_FAILED`, `FINAL_RESPONSE`) via SSE and persists 4 tables (`conversations`, `messages`, `executions`, `tool_execution_logs`).
- **Graceful Error Recovery:** Invalid expressions, division by zero, missing API keys, Tavily errors, Python timeouts, and database failures are surfaced clearly without crashing the application.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons, `react-markdown`, `remark-gfm`, `prism-react-renderer`
- **Backend:** Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy + `psycopg[binary]` (PostgreSQL-compatible) + local SQLite fallback
- **Agent & Tools:** LangChain, LangGraph (`StateGraph`), `langchain-groq`, `tavily-python`, AST Calculator, Restricted Child-Process / Docker Python Executor
- **Testing:** Pytest / `unittest`

---

## Architecture Overview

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
│   │   ├── agents/                      # agent.py, graph.py, state.py, prompts.py
│   │   ├── tools/                       # web_search.py, calculator.py, python_executor.py
│   │   ├── routes/                      # agent_routes.py, tool_routes.py, execution_routes.py, conversations.py, health.py
│   │   ├── schemas/                     # request.py, response.py (Pydantic v2)
│   │   ├── models/                      # execution.py (SQLAlchemy ORM models + dataclasses)
│   │   ├── database/                    # connection.py, repository.py
│   │   ├── services/                    # chat_service.py, execution_service.py
│   │   └── core/                        # config.py, errors.py, logging.py, middleware.py
│   ├── sandbox/Dockerfile               # Optional Alpine Python container image
│   ├── tests/                           # conftest.py, test_calculator.py, test_web_search.py, test_python_executor.py, test_agent.py, test_api.py
│   ├── .env.example
│   └── requirements.txt
├── docs/
│   ├── architecture.md
│   ├── example-executions.md
│   ├── requirements.md
│   └── screenshots/README.md
├── src/
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   ├── types.ts
│   └── components/                      # DashboardView, AgentWorkspaceView, ToolsView, HistoryView, DocsView, SettingsView, Sidebar, MarkdownRenderer, ConfirmModal
├── server.ts                            # Port 3000 Node/Vite dev gateway + FastAPI proxy
├── .env.example
├── .gitignore
├── metadata.json
├── package.json
└── README.md
```

---

## Installation & Environment Configuration

```bash
git clone https://github.com/shashikumar521/AgentX-AI.git
cd AgentX-AI
```

Copy `.env.example` to `.env` (and `backend/.env.example` to `backend/.env` when running FastAPI standalone):

```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
TAVILY_API_KEY=your_tavily_api_key
DATABASE_URL=your_postgresql_connection_string
FASTAPI_BACKEND_URL=http://localhost:8000
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

If `DATABASE_URL` is omitted or left as the placeholder string, AgentX AI runs in `Local Development (SQLite)` mode (`./agentx.db`). Never commit `.env` or real API keys.

---

## Running Backend & Frontend Locally

### 1. Run Python FastAPI Backend (Port 8000)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Run React Frontend & Dev Gateway (Port 3000)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. When FastAPI is running at `FASTAPI_BACKEND_URL`, `/api/*` requests proxy directly to FastAPI.

---

## API Endpoint Documentation

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service connectivity status (Groq, Tavily, Python Executor, Database) & task counts |
| `GET` | `/api/agent/status` | LangGraph orchestrator readiness, active tools, and model info |
| `POST` | `/api/agent/chat` | Synchronous LangGraph agent execution |
| `POST` | `/api/agent/chat/stream` | Real-time SSE execution trace stream |
| `GET` | `/api/executions` | List execution runs with `tool_execution_logs` and errors |
| `GET` / `DELETE` | `/api/executions/{execution_id}` | Inspect or delete a specific execution record |
| `GET` | `/api/tools` | Tool metadata and current availability |
| `POST` | `/api/tools/search` | Direct Tavily web search tool endpoint |
| `POST` | `/api/tools/calculate` | Direct safe AST calculator endpoint |
| `POST` | `/api/tools/python` | Direct restricted Python executor endpoint |
| `GET` / `POST` | `/api/conversations` | List or create conversations |
| `GET` / `PATCH` / `DELETE` | `/api/conversations/{id}` | Retrieve, rename, or delete a conversation |

---

## Testing Instructions & Verified Results

```bash
# Install backend packages first for full Pytest + FastAPI + SQLAlchemy coverage
pytest backend/tests -v

# Or run with Python stdlib unittest
python3 -m unittest discover -s backend/tests -v

# Frontend TypeScript check & production build
npm run lint
npm run build
```

**Latest Verified Results in This Workspace:**
- **Backend Python suite (`python3 -m unittest discover -s backend/tests -v`):** **26 tests discovered — 21 passed, 5 skipped** (`TestSQLAlchemyPersistence`, 3 `TestFastAPIEndpoints` tests, and `TestLiveIntegration` skip cleanly when `sqlalchemy`, `fastapi`, `httpx`, or live API keys are absent in the container Python environment).
- **Frontend (`npm run lint` & `npm run build`):** Both `tsc --noEmit` and Vite production build succeeded with zero errors.

---

## Example Executions

Detailed examples—separating **verified local runtime outputs** from **illustrative multi-step agent traces**—are documented in [docs/example-executions.md](docs/example-executions.md):

- **No-tool conversation:** `"What is artificial intelligence?"` → direct LLM answer, `0` tool calls.
- **Single-tool selection:** `"What is 1250 multiplied by 48?"` → selects `calculator` → `60,000`.
- **Multi-step reasoning:** `"Search for India's latest population estimate and calculate 5% of that population."` → `web_search` → `calculator` → cited final response.

---

## Screenshots

UI views are preserved in dark-navy Stitch styling and documented in [docs/screenshots/README.md](docs/screenshots/README.md):

- **Dashboard (`/`)** — Live service matrix, execution telemetry, and quick-launch multi-step scenarios.
- **AI Agent (`/agent`)** — Multi-turn chat, Markdown + syntax highlighting, grounding links, and **Agent Activity** trace sidebar.
- **Tool Explorer (`/tools`)** — Interactive test consoles for Web Search, Calculator, and Python Code Executor.
- **Execution History (`/history`)** — Filterable audit log table with inline `tool_execution_logs` and inspector modal.
- **Documentation (`/docs`) & Settings (`/settings`)** — Architecture diagram, endpoint reference, and safe server/database status.

---

## Limitations & Future Improvements

- **External API Dependency:** Live agent inference and web search require valid `GROQ_API_KEY` and `TAVILY_API_KEY` secrets plus internet access.
- **Python Execution Boundaries:** Default subprocess mode (`python3 -I`) provides restricted child-process execution (AST import/builtin limits, empty environment, timeouts) rather than a full OS/VM container; Docker mode (`PYTHON_SANDBOX_MODE=docker`) is available when stronger isolation is required.
- **Local SQLite Mode:** Default SQLite (`./agentx.db`) is meant for local development; supply a PostgreSQL `DATABASE_URL` for shared persistence.
- **Future Improvements:** Add user authentication for multi-user deployments, automated Playwright UI screenshot capture in CI, and optional streaming token-level output alongside tool trace events.
