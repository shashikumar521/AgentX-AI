# AgentX AI — System & Project Requirements

**Tagline:** Think Beyond. Execute Smarter.  
**Repository:** [https://github.com/shashikumar521/AgentX-AI](https://github.com/shashikumar521/AgentX-AI)

---

## A. Hardware Requirements

> **Note:** Minimum specifications below reflect what is needed to run the Python FastAPI backend, Node/Vite UI, and local SQLite storage in development. Recommended specifications are suggested developer workstation targets for smooth concurrent builds and IDE usage.

| Component | Verified Minimum (Local Dev) | Recommended Developer Workstation |
| :--- | :--- | :--- |
| **Processor** | Dual-core 64-bit x86_64 or ARM64 CPU (2.0 GHz+) | Quad-core CPU or better (Apple Silicon M-series / Intel i5 / AMD Ryzen 5+) |
| **RAM** | 4 GB RAM | 8 GB–16 GB RAM (for IDE, TypeScript compiler, Python venv, and optional Docker) |
| **Storage** | 1.5 GB free disk space (`node_modules`, `.venv`, and local SQLite file) | 5 GB+ free SSD storage |
| **Network** | Active broadband internet required for Groq LLM & Tavily Web Search APIs (offline local unit tests & calculator/Python tools work without internet) | Stable low-latency broadband connection |

---

## B. Software Requirements

- **Operating System:** Linux (Ubuntu 22.04+ / Debian 12+ verified in container), macOS 13+, or Windows 10/11 (native or WSL2)
- **Python:** Python `3.11+` (verified on Python `3.11.2`) with `venv` and `pip`
- **Node.js & npm:** Node.js `20+` (verified on Node `v22.23.5`) and `npm`
- **Version Control:** Git `2.30+`
- **Code Editor:** Visual Studio Code (recommended) or any modern TypeScript/Python editor
- **Web Browser:** Modern Chromium, Firefox, Safari, or Edge with ES2022 & Server-Sent Events (`EventSource` / `fetch` streaming) support
- **Docker (Optional):** Docker Engine / Docker Desktop if running `PYTHON_SANDBOX_MODE=docker` with `backend/sandbox/Dockerfile`

---

## C. Backend Requirements (`backend/requirements.txt`)

| Package | Version Constraint | Purpose |
| :--- | :--- | :--- |
| **FastAPI** | `fastapi>=0.115.0,<1.0.0` | REST & Server-Sent Events (SSE) API framework |
| **Uvicorn** | `uvicorn[standard]>=0.32.0,<1.0.0` | ASGI HTTP server |
| **Pydantic** | `pydantic>=2.9.0,<3.0.0` | Request validation & response schemas |
| **python-dotenv** | `python-dotenv>=1.0.1,<2.0.0` | `.env` environment variable loading |
| **HTTPX** | `httpx>=0.27.2,<1.0.0` | FastAPI `TestClient` transport & HTTP client support |
| **SQLAlchemy** | `sqlalchemy>=2.0.35,<3.0.0` | ORM & PostgreSQL/SQLite persistence layer |
| **Psycopg** | `psycopg[binary]>=3.2.0,<4.0.0` | PostgreSQL driver (`postgresql+psycopg://`) |
| **LangChain** | `langchain>=0.3.14,<0.4.0` | Core LLM & tool abstraction layer |
| **LangChain Core** | `langchain-core>=0.3.28,<0.4.0` | Message types, `@tool` decorator, structured schemas |
| **LangChain Groq** | `langchain-groq>=0.2.3,<0.3.0` | `ChatGroq` tool-calling LLM integration |
| **LangGraph** | `langgraph>=0.2.60,<0.3.0` | `StateGraph` autonomous agent loop (`agent` ↔ `tools`) |
| **Tavily Python** | `tavily-python>=0.5.0,<1.0.0` | Tavily Search API client (with stdlib `urllib` fallback) |
| **Pytest** | `pytest>=8.3.0,<9.0.0` | Automated unit & API test runner |

**Python Execution Environment:** Uses Python's `subprocess` (`python3 -I` isolated flag), `ast`, `tempfile`, and POSIX `resource` limits in restricted child-process mode, or optional Docker CLI container execution.

---

## D. Frontend Requirements (`package.json`)

### Runtime Dependencies

| Package | Version | Purpose |
| :--- | :--- | :--- |
| **React / React DOM** | `react@^19.0.1`, `react-dom@^19.0.1` | Component UI framework |
| **React Router** | `react-router-dom@^7.18.7` | Client-side routing across all 6 views |
| **Lucide React** | `lucide-react@^0.546.0` | Consistent UI iconography |
| **React Markdown** | `react-markdown@^10.1.0` | Safe Markdown rendering for agent answers |
| **Remark GFM** | `remark-gfm@^4.0.1` | GitHub Flavored Markdown tables and lists |
| **Prism React Renderer** | `prism-react-renderer@^2.4.1` | Syntax highlighting for code blocks |
| **Motion** | `motion@^12.23.24` | Smooth UI transitions |
| **Express & Dotenv** | `express@^4.21.2`, `dotenv@^17.2.3` | Local Node dev gateway & FastAPI `/api/*` proxy |

### Development & Build Dependencies

- **TypeScript:** `typescript@^7.0.2` (`tsc --noEmit`)
- **Vite & React Plugin:** `vite@^8.3.0`, `@vitejs/plugin-react@^6.1.1`
- **Tailwind CSS v4:** `tailwindcss@^4.3.3`, `@tailwindcss/vite@^4.3.3`
- **TypeScript Runner & Types:** `tsx@^4.21.0`, `@types/node@^22.14.0`, `@types/react@^19.3.0`, `@types/react-dom@^19.3.0`, `@types/express@^4.17.21`, `esbuild@^0.25.0`, `autoprefixer@^10.4.21`

---

## E. API and Environment Requirements

Configure variables in `.env` (copied from `.env.example`; never commit real keys):

| Variable | Required / Optional | Purpose |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | **Mandatory for live LLM agent** | Secret API key authenticating `ChatGroq` requests (kept server-side only) |
| `GROQ_MODEL` | Optional (default: `llama-3.3-70b-versatile`) | Tool-calling Groq model identifier |
| `TAVILY_API_KEY` | **Mandatory for live web search** | Secret API key authenticating Tavily Search API queries |
| `DATABASE_URL` | Optional (default: local SQLite `./agentx.db`) | PostgreSQL connection string (`postgresql://...`) for shared persistence; falls back cleanly to `Local Development (SQLite)` when omitted or left as placeholder |
| `FASTAPI_BACKEND_URL` | Optional (default: `http://localhost:8000`) | Target FastAPI URL when running the Node/Vite proxy gateway |
| `CORS_ORIGINS` | Optional (default: `http://localhost:5173,http://localhost:3000`) | Comma-separated allowed browser origins for FastAPI CORS middleware |
| `PYTHON_SANDBOX_MODE` | Optional (default: `auto`) | `auto` (Docker if built, else restricted subprocess), `subprocess`, or `docker` |

---

## F. Functional Requirements

1. **Natural-Language Query Processing:** Accept conversational prompts via `/api/agent/chat` and `/api/agent/chat/stream` with Pydantic validation.
2. **Autonomous Tool Selection:** Answer ordinary conceptual questions directly without invoking tools, while automatically selecting relevant tools when external data, math, or Python execution is needed.
3. **LangGraph-Based Agent Orchestration:** Route state transitions (`START → agent ↔ tools → END`) with iteration guards and structured tool binding.
4. **Web Search Functionality:** Query Tavily Search API and return structured titles, domains, valid `http(s)` URLs, and snippets.
5. **Mathematical Calculations:** Deterministically parse arithmetic, percentages (`5% of 1000`), powers (`**`, `^`), square roots (`sqrt()`, `√`), and parentheses using AST evaluation.
6. **Restricted Python Code Execution:** Execute Python 3 code outside the FastAPI process with stdout/stderr capture, exit codes, timeouts, and import/builtin restrictions.
7. **Multi-Step Tool Execution:** Chain multiple tools sequentially inside a single agent execution (e.g., `web_search` followed by `calculator`).
8. **Real-Time Execution Logs:** Stream concise, non-chain-of-thought step events (`REQUEST_RECEIVED`, `AGENT_DECISION`, `TOOL_SELECTED`, `TOOL_STARTED`, `TOOL_COMPLETED`, `TOOL_FAILED`, `FINAL_RESPONSE`) and store structured `tool_execution_logs`.
9. **Conversation Management:** Create, list, load, rename, clear, and delete multi-turn conversation threads.
10. **Error Handling and Recovery:** Surface readable, sanitized error messages for invalid requests, missing/invalid keys, math errors, Python timeouts, and database failures without crashing the agent.

---

## G. Non-Functional Requirements

- **Security:** API keys and DB URLs remain strictly server-side and are redacted from logs and error payloads; math avoids `eval()`; Python executes outside the FastAPI process; SQL queries use ORM/parameterized statements; rendered markdown/source links validate `http(s)://` URLs.
- **Reliability:** A single failed tool logs its failure in `tool_execution_logs` and reports back to LangGraph so the agent can recover cleanly; corrupt JSON history rows degrade gracefully.
- **Performance:** Streaming SSE updates prevent UI blocking; execution timeouts (`5–60s`) bound runaway Python loops and network requests.
- **Maintainability:** Clean separation across `agents/`, `tools/`, `routes/`, `schemas/`, `models/`, `database/`, `services/`, and `core/`, backed by modular test files.
- **Scalability:** Abstract `BaseRepository` allows switching cleanly between local SQLite development and PostgreSQL without altering routes or agent logic.
- **Usability & Responsiveness:** Preserved dark-navy Stitch UI works across desktop and mobile viewports with explicit connection status indicators.

---

## H. External Service Requirements

- **Groq API:** Requires a valid Groq account/API key supporting tool-calling models (`llama-3.3-70b-versatile` or equivalent).
- **Tavily Search API:** Requires a Tavily API key for live internet search; gracefully degraded when absent.
- **PostgreSQL (Optional):** Standard PostgreSQL 14+ instance via `DATABASE_URL` when persistent multi-session server storage is desired.
- **SQLite (Local Fallback):** Bundled via Python stdlib `sqlite3` and Node `node:sqlite` for zero-setup local development.
- **Docker (Optional):** Required only if `PYTHON_SANDBOX_MODE=docker` is chosen for container-level isolation (`backend/sandbox/Dockerfile`).

---

## I. System Limitations

- **External API & Internet Dependency:** Live agent reasoning and web search depend on Groq and Tavily availability, rate limits, and active internet connectivity.
- **Python Executor Security Boundaries:** In default subprocess mode (`python3 -I`), Python execution uses a separate child process with AST import/builtin restrictions, empty `PATH`, disabled `socket.socket`, POSIX `resource` limits, and timeouts. It is **not** a VM-grade or kernel-namespace sandbox; for stronger OS isolation, use a dedicated container (`PYTHON_SANDBOX_MODE=docker`).
- **Local SQLite Persistence Limits:** Local `./agentx.db` files are intended for single-machine development/evaluation and are excluded from Git—they do not provide shared cloud persistence across machines.
- **Language Model Limitations:** Tool selection quality and final prose accuracy depend on the underlying Groq LLM; numerical accuracy and factual grounding rely on delegating math to `calculator` and current facts to `web_search`.
