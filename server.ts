import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AgentSettings,
  Conversation,
  ExecutionRecord,
  ExecutionStep,
  GroundingSource,
  SearchResultItem,
  ToolCallSummary,
  ToolExecutionLog,
  ToolName,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const GROQ_MODEL = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
const SANDBOX_MODE = (process.env.PYTHON_SANDBOX_MODE || 'auto').trim().toLowerCase();
const SANDBOX_IMAGE = (process.env.PYTHON_SANDBOX_IMAGE || 'agentx-python-sandbox:latest').trim();
const FASTAPI_URL = (process.env.FASTAPI_BACKEND_URL || '').trim();

const PLACEHOLDER_SECRETS = new Set([
  '',
  'MY_GROQ_API_KEY',
  'your_groq_api_key',
  'MY_TAVILY_API_KEY',
  'your_tavily_api_key',
]);

function getGroqKey(): string {
  const key = (process.env.GROQ_API_KEY || '').trim();
  return key && !PLACEHOLDER_SECRETS.has(key) ? key : '';
}

function getTavilyKey(): string {
  const key = (process.env.TAVILY_API_KEY || '').trim();
  return key && !PLACEHOLDER_SECRETS.has(key) ? key : '';
}

function resolveSqlitePath(): string {
  const url = (process.env.DATABASE_URL || 'sqlite:///./agentx.db').trim();
  if (url.startsWith('sqlite:///')) {
    return url.slice('sqlite:///'.length) || './agentx.db';
  }
  return './agentx.db';
}

const db = new DatabaseSync(resolveSqlitePath());
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_calls_json TEXT NOT NULL DEFAULT '[]',
    sources_json TEXT NOT NULL DEFAULT '[]',
    timestamp TEXT NOT NULL,
    duration_sec REAL,
    created_order INTEGER NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS executions (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    user_request TEXT NOT NULL,
    final_response TEXT,
    tools_used TEXT NOT NULL,
    tool_calls_count INTEGER NOT NULL DEFAULT 0,
    events_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS tool_execution_logs (
    id TEXT PRIMARY KEY,
    execution_id TEXT NOT NULL,
    step_order INTEGER NOT NULL DEFAULT 1,
    tool_name TEXT NOT NULL,
    tool_input_json TEXT NOT NULL DEFAULT '{}',
    tool_output_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (execution_id) REFERENCES executions(id) ON DELETE CASCADE
  );
`);

try {
  const cols = db.prepare('PRAGMA table_info(executions)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'error_message')) {
    db.exec('ALTER TABLE executions ADD COLUMN error_message TEXT;');
  }
} catch {
  // ignore migration check failure
}

function utcIso(): string {
  return new Date().toISOString();
}

function clockTime(): string {
  return new Date().toISOString().slice(11, 19);
}

function displayDateTime(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ');
}

function relativeTime(iso: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (Number.isNaN(diff) || diff < 60) return 'now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function sanitizeError(msg: unknown): string {
  return String(msg || 'An unexpected error occurred.')
    .replace(/(gsk_[A-Za-z0-9_]+|tvly-[A-Za-z0-9_-]+|postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+|Bearer\s+[A-Za-z0-9._-]+)/g, '[REDACTED]')
    .slice(0, 400);
}

// Safe recursive-descent math evaluator supporting arithmetic, %, ^/**, sqrt/√, abs, round, pi, e (never uses eval)
function safeEvaluateMath(rawExpr: string): { value: number; formatted: string } {
  let expr = rawExpr.trim();
  if (!expr) throw new Error('Expression cannot be empty.');
  if (expr.length > 500) throw new Error('Expression exceeds maximum allowed length (500 characters).');

  expr = expr
    .replace(/(?<=\d),(?=\d{3}(?!\d))/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\*\*/g, '^');
  expr = expr.replace(/√\s*\(/g, 'sqrt(');
  expr = expr.replace(/√\s*([0-9]+(?:\.[0-9]+)?)/g, 'sqrt($1)');
  expr = expr.replace(
    /(\d+(?:\.\d+)?)\s*%\s*of\s*([+-]?\d+(?:\.\d+)?|\([^)]+\))/gi,
    '(($1 * 0.01) * $2)',
  );
  expr = expr.replace(/(\d+(?:\.\d+)?)\s*%/g, '($1 * 0.01)');

  if (!/^[0-9a-zA-Z_+\-*/().%\s^,]+$/.test(expr)) {
    throw new Error('Invalid calculation expression. Use numbers, +, -, *, /, %, ^, sqrt(), and ( ).');
  }

  let pos = 0;
  const skipWs = () => {
    while (pos < expr.length && /\s/.test(expr[pos])) pos++;
  };

  const parseExpression = (): number => {
    let left = parseTerm();
    while (true) {
      skipWs();
      if (expr[pos] === '+') {
        pos++;
        left += parseTerm();
      } else if (expr[pos] === '-') {
        pos++;
        left -= parseTerm();
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (true) {
      skipWs();
      if (expr[pos] === '*') {
        pos++;
        left *= parsePower();
      } else if (expr[pos] === '/') {
        pos++;
        const right = parsePower();
        if (right === 0) throw new Error('Division by zero is not allowed.');
        left /= right;
      } else if (expr[pos] === '%') {
        pos++;
        const right = parsePower();
        if (right === 0) throw new Error('Modulo by zero is not allowed.');
        left %= right;
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    skipWs();
    if (expr[pos] === '^') {
      pos++;
      const exp = parsePower();
      if (Math.abs(exp) > 1000) throw new Error('Exponent exceeds safe magnitude limit (1000).');
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    skipWs();
    if (expr[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (expr[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    skipWs();
    if (expr[pos] === '(') {
      pos++;
      const val = parseExpression();
      skipWs();
      if (expr[pos] !== ')') throw new Error('Mismatched parentheses in expression.');
      pos++;
      return val;
    }

    if (/[a-zA-Z_]/.test(expr[pos] || '')) {
      const startId = pos;
      while (pos < expr.length && /[a-zA-Z0-9_]/.test(expr[pos])) pos++;
      const ident = expr.slice(startId, pos).toLowerCase();
      skipWs();
      if (expr[pos] === '(') {
        pos++;
        const args: number[] = [parseExpression()];
        skipWs();
        while (expr[pos] === ',') {
          pos++;
          args.push(parseExpression());
          skipWs();
        }
        if (expr[pos] !== ')') throw new Error('Mismatched parentheses in function call.');
        pos++;
        if (ident === 'sqrt') {
          if (args.length !== 1) throw new Error('sqrt() accepts exactly 1 argument.');
          if (args[0] < 0) throw new Error('Square root of a negative number is not supported.');
          return Math.sqrt(args[0]);
        }
        if (ident === 'abs') {
          if (args.length !== 1) throw new Error('abs() accepts exactly 1 argument.');
          return Math.abs(args[0]);
        }
        if (ident === 'round') {
          if (args.length === 1) return Math.round(args[0]);
          if (args.length === 2) {
            const digits = Math.max(-15, Math.min(15, Math.trunc(args[1])));
            const factor = Math.pow(10, digits);
            return Math.round(args[0] * factor) / factor;
          }
          throw new Error('round() accepts 1 or 2 arguments.');
        }
        throw new Error(`Function '${ident}' is not permitted.`);
      }
      if (ident === 'pi') return Math.PI;
      if (ident === 'e') return Math.E;
      throw new Error(`Unsupported identifier '${ident}' in expression.`);
    }

    const start = pos;
    let hasDot = false;
    while (pos < expr.length && (/[0-9]/.test(expr[pos]) || (expr[pos] === '.' && !hasDot))) {
      if (expr[pos] === '.') hasDot = true;
      pos++;
    }
    if (start === pos) throw new Error('Invalid calculation syntax.');
    const num = Number(expr.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Numeric overflow.');
    return num;
  };

  const value = parseExpression();
  skipWs();
  if (pos < expr.length) throw new Error(`Unexpected token "${expr[pos]}".`);
  if (!Number.isFinite(value)) throw new Error('Result is not finite.');

  const rounded = Number.isInteger(value) && Math.abs(value) < 1e15 ? value : Number(value.toFixed(8));
  const formatted = rounded.toLocaleString('en-US', { maximumFractionDigits: 8 });
  return { value: rounded, formatted };
}

function checkDockerSandbox(): { available: boolean; reason: string } {
  try {
    const whichRes = spawnSync('which', ['docker'], { encoding: 'utf8', timeout: 2000 });
    if (whichRes.status !== 0) {
      return { available: false, reason: 'Docker CLI is not installed in this runtime.' };
    }
    const ping = spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], {
      encoding: 'utf8',
      timeout: 3000,
    });
    if (ping.status !== 0) {
      return { available: false, reason: 'Docker daemon is not running or unreachable.' };
    }
    const img = spawnSync('docker', ['image', 'inspect', SANDBOX_IMAGE], {
      encoding: 'utf8',
      timeout: 3000,
    });
    if (img.status !== 0) {
      return {
        available: false,
        reason: `Sandbox image '${SANDBOX_IMAGE}' not found.`,
      };
    }
    return { available: true, reason: 'Restricted Docker Python sandbox ready.' };
  } catch {
    return { available: false, reason: 'Docker sandbox check failed.' };
  }
}

function getSandboxCapability(): { available: boolean; mode: 'docker' | 'subprocess' | 'unavailable'; reason: string } {
  const docker = checkDockerSandbox();
  if (SANDBOX_MODE === 'docker') {
    return { available: docker.available, mode: docker.available ? 'docker' : 'unavailable', reason: docker.reason };
  }
  if (docker.available && SANDBOX_MODE !== 'subprocess') {
    return { available: true, mode: 'docker', reason: docker.reason };
  }
  const pyCheck = spawnSync('python3', ['--version'], { encoding: 'utf8', timeout: 2000 });
  if (pyCheck.status !== 0) {
    return { available: false, mode: 'unavailable', reason: 'Python 3 interpreter not available.' };
  }
  return {
    available: true,
    mode: 'subprocess',
    reason: 'Restricted child-process Python executor ready (separate process, AST/import/timeout limits; not a VM-grade OS container).',
  };
}

function runPythonSandbox(code: string, timeoutSeconds = 15) {
  const cap = getSandboxCapability();
  if (!cap.available) {
    const err = new Error(`Python execution sandbox is unavailable: ${cap.reason}`);
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const boundedTimeout = Math.max(5, Math.min(timeoutSeconds, 60));
  const timeoutMs = boundedTimeout * 1000;

  if (cap.mode === 'docker') {
    const containerName = `agentx-sandbox-${crypto.randomBytes(6).toString('hex')}`;
    const t0 = performance.now();
    const proc = spawnSync(
      'docker',
      [
        'run',
        '--rm',
        '--name',
        containerName,
        '--network',
        'none',
        '--memory',
        '128m',
        '--memory-swap',
        '128m',
        '--cpus',
        '0.5',
        '--pids-limit',
        '64',
        '--read-only',
        '--tmpfs',
        '/tmp:rw,noexec,nosuid,size=16m',
        '--cap-drop',
        'ALL',
        '--security-opt',
        'no-new-privileges',
        '-i',
        SANDBOX_IMAGE,
        '-',
      ],
      { input: code, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 },
    );
    const durationMs = Math.round(performance.now() - t0);
    if (proc.error && (proc.error as NodeJS.ErrnoException).code === 'ETIMEDOUT') {
      spawnSync('docker', ['kill', containerName], { timeout: 2000 });
      return {
        stdout: (proc.stdout || '').trim(),
        stderr: `TimeoutError: Execution exceeded ${boundedTimeout}s Docker sandbox limit.`,
        exitCode: 124,
        status: 'Timeout',
        durationMs,
        mode: 'docker',
      };
    }
    return {
      stdout: (proc.stdout || '').trim(),
      stderr: (proc.stderr || '').trim(),
      exitCode: proc.status ?? 1,
      status: proc.status === 0 ? 'Completed' : 'Failed',
      durationMs,
      mode: 'docker',
    };
  }

  // Delegate to backend/app/tools/python_executor.py isolated subprocess sandbox via python3 -I
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentx_py_'));
  const t0 = performance.now();
  try {
    const runnerScript = `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.resolve(process.cwd(), 'backend'))})
from app.tools.python_executor import _run_isolated_subprocess_sandbox
code = sys.stdin.read()
res = _run_isolated_subprocess_sandbox(code, ${boundedTimeout})
print(json.dumps(res))
`;
    const proc = spawnSync('python3', ['-c', runnerScript], {
      input: code,
      encoding: 'utf8',
      cwd: tmpDir,
      timeout: timeoutMs + 2000,
      maxBuffer: 128 * 1024,
    });
    if (proc.status === 0 && proc.stdout) {
      return JSON.parse(proc.stdout.trim());
    }
    return {
      stdout: '',
      stderr: (proc.stderr || 'Sandbox execution failed.').trim(),
      exitCode: proc.status ?? 1,
      status: 'Failed',
      durationMs: Math.round(performance.now() - t0),
      mode: 'subprocess',
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runTavilySearch(query: string, maxResults = 5) {
  const apiKey = getTavilyKey();
  if (!apiKey) {
    const err = new Error('Tavily Search API is unavailable: TAVILY_API_KEY is not configured.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  const t0 = performance.now();
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      max_results: Math.max(1, Math.min(maxResults, 10)),
      include_answer: true,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const err = new Error(
      res.status === 401 || res.status === 403
        ? 'Tavily API key is invalid or unauthorized.'
        : res.status === 429
        ? 'Tavily Search rate limit exceeded.'
        : `Tavily Search error (HTTP ${res.status}).`,
    );
    (err as Error & { statusCode?: number }).statusCode = 502;
    throw err;
  }
  const raw = (await res.json()) as {
    answer?: string;
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };
  const results: SearchResultItem[] = (raw.results || [])
    .filter((r) => Boolean(r.url && (r.url.startsWith('http://') || r.url.startsWith('https://'))))
    .map((r) => {
      let host = 'web';
      try {
        host = new URL(r.url!).hostname.replace(/^www\./, '');
      } catch {
        host = 'web';
      }
      return {
        source_title: r.title || host,
        website_name: host,
        source_url: r.url!,
        relevant_snippets: r.content ? [r.content] : [],
      };
    });

  const summary =
    raw.answer?.trim() ||
    results
      .slice(0, 3)
      .map((r) => `- ${r.source_title}: ${r.relevant_snippets[0]?.slice(0, 220) || r.source_url}`)
      .join('\n') ||
    `No web search results were found for "${query}".`;

  return {
    query,
    summary,
    results,
    execution_duration_ms: Math.round(performance.now() - t0),
  };
}

function hydrateConversation(row: Record<string, unknown>): Conversation {
  const convId = String(row.id);
  const msgRows = db
    .prepare(
      `SELECT id, role, content, tool_calls_json, sources_json, timestamp, duration_sec
       FROM messages WHERE conversation_id = ? ORDER BY created_order ASC`,
    )
    .all(convId) as Array<Record<string, unknown>>;

  const execRow = db
    .prepare(
      `SELECT events_json, duration_ms FROM executions
       WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1`,
    )
    .get(convId) as Record<string, unknown> | undefined;

  return {
    id: convId,
    title: String(row.title),
    time: relativeTime(String(row.updated_at)),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    messages: msgRows.map((m) => ({
      id: String(m.id),
      role: m.role as 'user' | 'assistant',
      content: String(m.content),
      toolCalls: JSON.parse(String(m.tool_calls_json || '[]')),
      sources: JSON.parse(String(m.sources_json || '[]')),
      timestamp: String(m.timestamp),
      durationSec: m.duration_sec !== null ? Number(m.duration_sec) : undefined,
    })),
    activitySteps: execRow ? JSON.parse(String(execRow.events_json || '[]')) : [],
    activityDurationSec: execRow ? Number((Number(execRow.duration_ms || 0) / 1000).toFixed(2)) : 0,
  };
}

function listConversations(): Conversation[] {
  const rows = db
    .prepare('SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC')
    .all() as Array<Record<string, unknown>>;
  return rows.map(hydrateConversation);
}

function listExecutions(): ExecutionRecord[] {
  const rows = db
    .prepare(
      `SELECT id, conversation_id, user_request, final_response, tools_used, tool_calls_count,
              events_json, status, error_message, created_at, duration_ms
       FROM executions ORDER BY created_at DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const execId = String(r.id);
    const events: ExecutionStep[] = JSON.parse(String(r.events_json || '[]'));
    const durationMs = Number(r.duration_ms || 0);
    const logRows = db
      .prepare(
        `SELECT id, execution_id, step_order, tool_name, tool_input_json, tool_output_json,
                status, duration_ms, error_message, created_at
         FROM tool_execution_logs WHERE execution_id = ? ORDER BY step_order ASC`,
      )
      .all(execId) as Array<Record<string, unknown>>;

    const toolLogs: ToolExecutionLog[] = logRows.map((lg) => ({
      id: String(lg.id),
      executionId: String(lg.execution_id),
      stepOrder: Number(lg.step_order),
      toolName: String(lg.tool_name),
      toolInput: JSON.parse(String(lg.tool_input_json || '{}')),
      toolOutput: JSON.parse(String(lg.tool_output_json || '{}')),
      status: String(lg.status),
      durationMs: Number(lg.duration_ms || 0),
      errorMessage: lg.error_message ? String(lg.error_message) : null,
      createdAt: String(lg.created_at),
    }));

    return {
      id: execId,
      conversationId: String(r.conversation_id),
      task: String(r.user_request),
      finalResponse: r.final_response ? String(r.final_response) : null,
      tools: String(r.tools_used),
      calls: Number(r.tool_calls_count || 0),
      status: r.status as 'Successful' | 'Failed' | 'Running',
      errorMessage: r.error_message ? String(r.error_message) : null,
      datetime: displayDateTime(String(r.created_at)),
      duration: `${(durationMs / 1000).toFixed(2)}s`,
      durationMs,
      events,
      toolLogs,
      payload: {
        executionId: execId,
        tools: String(r.tools_used),
        errorMessage: r.error_message ? String(r.error_message) : null,
        events: events.map((e) => `${e.stepLabel} · ${e.title}: ${e.summary}`),
        toolLogs,
        finalResponse: r.final_response ? String(r.final_response) : null,
      },
    };
  });
}

async function runGroqAgent(params: {
  conversationId: string;
  message: string;
  settings?: AgentSettings;
  onEvent?: (evt: ExecutionStep) => void;
}) {
  const groqKey = getGroqKey();
  if (!groqKey) {
    const err = new Error('GROQ_API_KEY is not configured. Add your Groq API key in environment secrets.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const nowIso = utcIso();
  let convRow = db
    .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
    .get(params.conversationId) as Record<string, unknown> | undefined;

  if (!convRow) {
    const title = params.message.slice(0, 42) + (params.message.length > 42 ? '...' : '');
    db.prepare('INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
      params.conversationId,
      title,
      nowIso,
      nowIso,
    );
    convRow = db
      .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
      .get(params.conversationId) as Record<string, unknown>;
  }

  const existingConv = hydrateConversation(convRow);
  if (existingConv.messages.length === 0) {
    const title = params.message.slice(0, 42) + (params.message.length > 42 ? '...' : '');
    db.prepare('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?').run(
      title,
      nowIso,
      params.conversationId,
    );
  }

  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(created_order), 0) AS m FROM messages WHERE conversation_id = ?')
    .get(params.conversationId) as { m: number };

  const userMsgId = `msg-${crypto.randomBytes(5).toString('hex')}`;
  db.prepare(
    `INSERT INTO messages (id, conversation_id, role, content, tool_calls_json, sources_json, timestamp, duration_sec, created_order)
     VALUES (?, ?, 'user', ?, '[]', '[]', ?, NULL, ?)`,
  ).run(userMsgId, params.conversationId, params.message, clockTime(), Number(maxOrderRow.m) + 1);

  const toolsEnabled = params.settings?.toolsEnabled ?? {
    web_search: true,
    calculator: true,
    python_sandbox: true,
  };
  const maxIter = Math.min(25, Math.max(1, params.settings?.maxExecutionSteps ?? 10));
  const toolTimeout = Math.min(60, Math.max(5, params.settings?.toolTimeoutSeconds ?? 15));

  const events: ExecutionStep[] = [];
  const toolSummaries: ToolCallSummary[] = [];
  const toolLogsToSave: Array<{
    stepOrder: number;
    toolName: string;
    toolInput: unknown;
    toolOutput: unknown;
    status: string;
    durationMs: number;
    errorMessage: string | null;
    createdAt: string;
  }> = [];
  const sources: GroundingSource[] = [];
  let stepNum = 1;
  let logOrder = 1;

  const emit = (evt: ExecutionStep) => {
    events.push(evt);
    params.onEvent?.(evt);
  };

  emit({
    id: `evt-${crypto.randomBytes(5).toString('hex')}`,
    event_type: 'REQUEST_RECEIVED',
    tool_name: null,
    stepLabel: `STEP ${stepNum++}`,
    title: 'REQUEST RECEIVED',
    summary: "Agent received the user's task.",
    status: 'Completed',
    durationLabel: 'Completed',
    timestamp: clockTime(),
    payload: { task: params.message },
  });

  const toolDefs: Array<Record<string, unknown>> = [];
  if (toolsEnabled.web_search) {
    toolDefs.push({
      type: 'function',
      function: {
        name: 'web_search',
        description: 'Search the internet via Tavily for current information, statistics, exchange rates, and sources.',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string', description: 'Search query' } },
          required: ['query'],
        },
      },
    });
  }
  if (toolsEnabled.calculator) {
    toolDefs.push({
      type: 'function',
      function: {
        name: 'calculator',
        description: 'Evaluate exact arithmetic expressions (+, -, *, /, %, ^, sqrt(), parentheses, decimals, percentages).',
        parameters: {
          type: 'object',
          properties: { expression: { type: 'string', description: 'Math expression to evaluate' } },
          required: ['expression'],
        },
      },
    });
  }
  if (toolsEnabled.python_sandbox) {
    toolDefs.push({
      type: 'function',
      function: {
        name: 'python_sandbox',
        description: 'Execute Python 3 code in a restricted sandbox and capture stdout/stderr.',
        parameters: {
          type: 'object',
          properties: { code: { type: 'string', description: 'Python 3 code with print() statements' } },
          required: ['code'],
        },
      },
    });
  }

  const groqMessages: Array<Record<string, unknown>> = [
    {
      role: 'system',
      content:
        'You are AgentX AI, an autonomous AI agent powered by LangChain and LangGraph via Groq. ' +
        'Answer conceptual questions directly without tools. Use web_search for current info, calculator for arithmetic/sqrt, ' +
        'and python_sandbox for Python execution. Never fabricate tool results. If a tool fails, explain gracefully.',
    },
    ...existingConv.messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: params.message },
  ];

  const runT0 = performance.now();
  let finalResponse = '';

  try {
    for (let iter = 0; iter < maxIter; iter++) {
      const llmRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: groqMessages,
          temperature: 0.1,
          ...(toolDefs.length > 0 ? { tools: toolDefs, tool_choice: 'auto' } : {}),
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!llmRes.ok) {
        const errText = await llmRes.text();
        const err = new Error(
          llmRes.status === 401
            ? 'Groq API key is invalid or unauthorized.'
            : llmRes.status === 429
            ? 'Groq API rate limit exceeded. Please retry shortly.'
            : `Groq API error (HTTP ${llmRes.status}): ${sanitizeError(errText)}`,
        );
        (err as Error & { statusCode?: number }).statusCode = llmRes.status === 401 ? 503 : 502;
        throw err;
      }

      const completion = (await llmRes.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }>;
          };
        }>;
      };
      const choiceMsg = completion.choices?.[0]?.message;
      const toolCalls = choiceMsg?.tool_calls || [];

      if (toolCalls.length === 0) {
        emit({
          id: `evt-${crypto.randomBytes(5).toString('hex')}`,
          event_type: 'AGENT_DECISION',
          tool_name: null,
          stepLabel: `STEP ${stepNum++}`,
          title: 'AGENT DECISION',
          summary: 'Agent determined no further tool calls are needed.',
          status: 'Completed',
          durationLabel: 'Completed',
          timestamp: clockTime(),
        });
        finalResponse = (choiceMsg?.content || '').trim() || 'Task completed.';
        break;
      }

      groqMessages.push({
        role: 'assistant',
        content: choiceMsg?.content || null,
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        const toolName = tc.function.name as ToolName;
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(tc.function.arguments || '{}');
        } catch {
          args = {};
        }

        emit({
          id: `evt-${crypto.randomBytes(5).toString('hex')}`,
          event_type: 'TOOL_SELECTED',
          tool_name: toolName,
          stepLabel: `STEP ${stepNum++}`,
          title: 'TOOL SELECTED',
          summary: `Selected ${toolName} tool.`,
          status: 'Completed',
          durationLabel: 'Completed',
          timestamp: clockTime(),
          payload: { tool: toolName, input: args },
        });

        emit({
          id: `evt-${crypto.randomBytes(5).toString('hex')}`,
          event_type: 'TOOL_STARTED',
          tool_name: toolName,
          stepLabel: `STEP ${stepNum}`,
          title: `${toolName.toUpperCase()} RUNNING`,
          summary: `Executing ${toolName}...`,
          status: 'Running',
          durationLabel: 'Running',
          timestamp: clockTime(),
          payload: args,
        });

        const t0 = performance.now();
        try {
          let toolOutputStr = '';
          let toolPayload: unknown = null;

          if (toolName === 'web_search') {
            const sr = await runTavilySearch(String(args.query || ''), 5);
            toolPayload = sr;
            toolOutputStr = JSON.stringify(sr);
            for (const item of sr.results) {
              if (!sources.some((s) => s.url === item.source_url)) {
                sources.push({
                  title: item.source_title,
                  url: item.source_url,
                  website: item.website_name,
                });
              }
            }
          } else if (toolName === 'calculator') {
            const calc = safeEvaluateMath(String(args.expression || ''));
            toolPayload = calc;
            toolOutputStr = `${args.expression} = ${calc.formatted} (raw=${calc.value})`;
          } else if (toolName === 'python_sandbox') {
            const py = runPythonSandbox(String(args.code || ''), toolTimeout);
            toolPayload = py;
            toolOutputStr = JSON.stringify(py);
          } else {
            throw new Error(`Unknown tool "${toolName}".`);
          }

          const durMs = Math.round(performance.now() - t0);
          const durSec = Number(Math.max(0.01, durMs / 1000).toFixed(2));
          toolSummaries.push({ tool: toolName, durationSec: durSec });

          const pyPayload =
            toolName === 'python_sandbox' && toolPayload && typeof toolPayload === 'object'
              ? (toolPayload as { status?: string; stderr?: string })
              : null;
          const isToolFailure = Boolean(pyPayload && (pyPayload.status === 'Failed' || pyPayload.status === 'Timeout'));
          const logStatus = isToolFailure && pyPayload?.status ? pyPayload.status : 'Completed';
          const logError = isToolFailure ? sanitizeError(pyPayload?.stderr || 'Execution failed') : null;

          toolLogsToSave.push({
            stepOrder: logOrder++,
            toolName,
            toolInput: args,
            toolOutput: toolPayload,
            status: logStatus,
            durationMs: durMs,
            errorMessage: logError,
            createdAt: utcIso(),
          });

          emit({
            id: `evt-${crypto.randomBytes(5).toString('hex')}`,
            event_type: isToolFailure ? 'TOOL_FAILED' : 'TOOL_COMPLETED',
            tool_name: toolName,
            stepLabel: `STEP ${stepNum++}`,
            title: isToolFailure ? `${toolName.toUpperCase()} ${logStatus.toUpperCase()}` : `${toolName.toUpperCase()} COMPLETED`,
            summary: isToolFailure && logError ? logError.slice(0, 220) : `${toolName} finished in ${durSec.toFixed(2)}s.`,
            status: isToolFailure ? 'Failed' : 'Completed',
            durationLabel: isToolFailure ? logStatus : `${durSec.toFixed(2)}s`,
            duration_ms: durMs,
            timestamp: clockTime(),
            detailLabel: isToolFailure ? 'Error' : 'Input & Output',
            payload: { input: args, output: toolPayload },
          });

          groqMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: toolOutputStr,
          });
        } catch (toolErr) {
          const durMs = Math.round(performance.now() - t0);
          const errStr = sanitizeError(toolErr instanceof Error ? toolErr.message : toolErr);
          toolLogsToSave.push({
            stepOrder: logOrder++,
            toolName,
            toolInput: args,
            toolOutput: {},
            status: 'Failed',
            durationMs: durMs,
            errorMessage: errStr,
            createdAt: utcIso(),
          });
          emit({
            id: `evt-${crypto.randomBytes(5).toString('hex')}`,
            event_type: 'TOOL_FAILED',
            tool_name: toolName,
            stepLabel: `STEP ${stepNum++}`,
            title: 'TOOL EXECUTION FAILED',
            summary: errStr,
            status: 'Failed',
            durationLabel: 'Failed',
            duration_ms: durMs,
            timestamp: clockTime(),
            detailLabel: 'Error',
            payload: { input: args, error: errStr },
          });
          groqMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: `${toolName} failed: ${errStr}`,
          });
        }
      }
    }

    if (!finalResponse) {
      finalResponse = 'Maximum execution iterations reached.';
    }
  } catch (err) {
    const durMs = Math.round(performance.now() - runT0);
    const errText = sanitizeError(err instanceof Error ? err.message : err);
    const errEvt: ExecutionStep = {
      id: `evt-${crypto.randomBytes(5).toString('hex')}`,
      event_type: 'AGENT_FAILED',
      tool_name: null,
      stepLabel: 'ERROR',
      title: 'AGENT EXECUTION FAILED',
      summary: errText,
      status: 'Failed',
      durationLabel: 'Failed',
      duration_ms: durMs,
      timestamp: clockTime(),
      payload: { error: errText },
    };
    params.onEvent?.(errEvt);
    db.prepare(
      `INSERT INTO executions (id, conversation_id, user_request, final_response, tools_used, tool_calls_count, events_json, status, error_message, created_at, duration_ms)
       VALUES (?, ?, ?, NULL, 'none', 0, ?, 'Failed', ?, ?, ?)`,
    ).run(
      `exec-${crypto.randomBytes(5).toString('hex')}`,
      params.conversationId,
      params.message,
      JSON.stringify([...events, errEvt]),
      errText,
      utcIso(),
      durMs,
    );
    throw err;
  }

  const totalMs = Math.round(performance.now() - runT0);
  const durationSec = Number((totalMs / 1000).toFixed(2));

  emit({
    id: `evt-${crypto.randomBytes(5).toString('hex')}`,
    event_type: 'FINAL_RESPONSE',
    tool_name: null,
    stepLabel: `STEP ${stepNum}`,
    title: 'FINAL RESPONSE',
    summary: 'Agent generated the final answer.',
    status: 'Completed',
    durationLabel: 'Completed',
    duration_ms: totalMs,
    timestamp: clockTime(),
  });

  const assistantMsgId = `msg-${crypto.randomBytes(5).toString('hex')}`;
  const orderAfter = db
    .prepare('SELECT COALESCE(MAX(created_order), 0) AS m FROM messages WHERE conversation_id = ?')
    .get(params.conversationId) as { m: number };
  const msgClock = clockTime();
  db.prepare(
    `INSERT INTO messages (id, conversation_id, role, content, tool_calls_json, sources_json, timestamp, duration_sec, created_order)
     VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?, ?)`,
  ).run(
    assistantMsgId,
    params.conversationId,
    finalResponse,
    JSON.stringify(toolSummaries),
    JSON.stringify(sources),
    msgClock,
    durationSec,
    Number(orderAfter.m) + 1,
  );
  db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(utcIso(), params.conversationId);

  const uniqueTools = Array.from(new Set(toolSummaries.map((t) => t.tool)));
  const execId = `exec-${crypto.randomBytes(5).toString('hex')}`;
  db.prepare(
    `INSERT INTO executions (id, conversation_id, user_request, final_response, tools_used, tool_calls_count, events_json, status, error_message, created_at, duration_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Successful', NULL, ?, ?)`,
  ).run(
    execId,
    params.conversationId,
    params.message,
    finalResponse,
    uniqueTools.join(', ') || 'direct_llm',
    toolSummaries.length,
    JSON.stringify(events),
    utcIso(),
    totalMs,
  );

  const insertLog = db.prepare(
    `INSERT INTO tool_execution_logs (id, execution_id, step_order, tool_name, tool_input_json, tool_output_json, status, duration_ms, error_message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const lg of toolLogsToSave) {
    insertLog.run(
      `tlog-${crypto.randomBytes(5).toString('hex')}`,
      execId,
      lg.stepOrder,
      lg.toolName,
      JSON.stringify(lg.toolInput),
      JSON.stringify(lg.toolOutput),
      lg.status,
      lg.durationMs,
      lg.errorMessage,
      lg.createdAt,
    );
  }

  const updatedRow = db
    .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
    .get(params.conversationId) as Record<string, unknown>;

  return {
    conversation: hydrateConversation(updatedRow),
    message: {
      id: assistantMsgId,
      role: 'assistant' as const,
      content: finalResponse,
      toolCalls: toolSummaries,
      sources,
      timestamp: msgClock,
      durationSec,
    },
    execution: listExecutions()[0],
  };
}

async function tryProxyToFastAPI(req: express.Request, res: express.Response): Promise<boolean> {
  if (!FASTAPI_URL) return false;
  try {
    const targetUrl = `${FASTAPI_URL.replace(/\/$/, '')}${req.originalUrl}`;
    const init: RequestInit = {
      method: req.method,
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45000),
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      init.body = JSON.stringify(req.body ?? {});
    }
    const upstream = await fetch(targetUrl, init);
    const contentType = upstream.headers.get('content-type') || '';
    res.status(upstream.status);
    if (contentType.includes('text/event-stream') && upstream.body) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
      res.end();
      return true;
    }
    const bodyText = await upstream.text();
    res.setHeader('Content-Type', contentType || 'application/json');
    res.send(bodyText);
    return true;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', async (req, res, next) => {
    if (await tryProxyToFastAPI(req, res)) return;
    next();
  });

  app.get('/api/health', (_req, res) => {
    const groqConfigured = Boolean(getGroqKey());
    const tavilyConfigured = Boolean(getTavilyKey());
    const sandbox = getSandboxCapability();
    const execs = listExecutions();
    const completedTasks = execs.filter((e) => e.status === 'Successful').length;
    const failedTasks = execs.filter((e) => e.status === 'Failed').length;

    const warnings: string[] = [];
    if (!groqConfigured) warnings.push('GROQ_API_KEY is not configured.');
    if (!tavilyConfigured) warnings.push('TAVILY_API_KEY is not configured.');
    if (!sandbox.available) warnings.push(sandbox.reason);

    const status =
      groqConfigured && tavilyConfigured && sandbox.available
        ? 'online'
        : groqConfigured || tavilyConfigured || sandbox.available
        ? 'degraded'
        : 'offline';

    const availableTools = [tavilyConfigured, true, sandbox.available].filter(Boolean).length;

    res.json({
      status,
      modelProvider: 'Groq API',
      modelName: GROQ_MODEL,
      modelConfigured: groqConfigured,
      databaseProvider: 'Local Development (SQLite)',
      databaseConnected: true,
      services: {
        llm: {
          connected: groqConfigured,
          provider: 'Groq',
          model: GROQ_MODEL,
          message: groqConfigured ? 'Groq API key configured.' : 'GROQ_API_KEY missing.',
        },
        web_search: {
          connected: tavilyConfigured,
          provider: 'Tavily',
          message: tavilyConfigured ? 'Tavily API key configured.' : 'TAVILY_API_KEY missing.',
        },
        calculator: {
          connected: true,
          provider: 'AST / Safe Math Parser',
          message: 'Deterministic math parser ready (arithmetic, %, powers, sqrt).',
        },
        python_sandbox: {
          connected: sandbox.available,
          provider: sandbox.mode === 'docker' ? 'Docker Container' : 'Restricted Child Process',
          message: sandbox.reason,
        },
        database: {
          connected: true,
          provider: 'Local Development (SQLite)',
          message: 'Local development SQLite storage active (set FASTAPI_BACKEND_URL + DATABASE_URL for PostgreSQL).',
        },
      },
      availableTools,
      completedTasks,
      failedTasks,
      totalExecutions: execs.length,
      configWarnings: warnings,
    });
  });

  app.get('/api/agent/status', (_req, res) => {
    const groqConfigured = Boolean(getGroqKey());
    const tavilyConfigured = Boolean(getTavilyKey());
    const sandbox = getSandboxCapability();
    const execs = listExecutions();
    const completedTasks = execs.filter((e) => e.status === 'Successful').length;
    const failedTasks = execs.filter((e) => e.status === 'Failed').length;

    const activeTools = ['calculator'];
    if (tavilyConfigured) activeTools.unshift('web_search');
    if (sandbox.available) activeTools.push('python_sandbox');

    res.json({
      ready: groqConfigured,
      orchestrator: 'LangChain + LangGraph StateGraph',
      modelProvider: 'Groq API',
      modelName: GROQ_MODEL,
      modelConfigured: groqConfigured,
      databaseProvider: 'Local Development (SQLite)',
      databaseConnected: true,
      activeTools,
      totalExecutions: execs.length,
      completedTasks,
      failedTasks,
    });
  });

  app.get('/api/tools', (_req, res) => {
    const tavilyConfigured = Boolean(getTavilyKey());
    const sandbox = getSandboxCapability();
    res.json([
      {
        id: 'web_search',
        name: 'Web Search',
        description: 'Search the internet via Tavily Search API for current information and sources.',
        status: tavilyConfigured ? 'Available' : 'Unavailable (Missing TAVILY_API_KEY)',
        available: tavilyConfigured,
        reason: tavilyConfigured ? undefined : 'Set TAVILY_API_KEY in backend environment.',
      },
      {
        id: 'calculator',
        name: 'Calculator',
        description: 'Deterministic mathematical parser supporting arithmetic, percentages, powers, sqrt(), and parentheses.',
        status: 'Available',
        available: true,
      },
      {
        id: 'python_sandbox',
        name: 'Python Code Executor (Restricted Environment)',
        description: 'Executes Python 3 programs in a separate restricted child process or Docker container with AST, resource, and timeout limits.',
        status: sandbox.available
          ? sandbox.mode === 'docker'
            ? 'Docker Container Ready'
            : 'Restricted Subprocess Ready'
          : 'Executor Unavailable',
        available: sandbox.available,
        reason: sandbox.reason,
      },
    ]);
  });

  app.get('/api/conversations', (_req, res) => {
    res.json(listConversations());
  });

  app.post('/api/conversations', (req, res) => {
    const title = String(req.body?.title || 'New Agent Session').trim().slice(0, 120) || 'New Agent Session';
    const id = `conv-${crypto.randomBytes(5).toString('hex')}`;
    const now = utcIso();
    db.prepare('INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
      id,
      title,
      now,
      now,
    );
    const row = db
      .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
      .get(id) as Record<string, unknown>;
    res.status(201).json(hydrateConversation(row));
  });

  app.get('/api/conversations/:id', (req, res) => {
    const row = db
      .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
      .get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json(hydrateConversation(row));
  });

  app.patch('/api/conversations/:id', (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    if (!title) {
      res.status(400).json({ error: 'Conversation title cannot be empty.' });
      return;
    }
    const info = db
      .prepare('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?')
      .run(title, utcIso(), req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const row = db
      .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
      .get(req.params.id) as Record<string, unknown>;
    res.json(hydrateConversation(row));
  });

  app.delete('/api/conversations/:id', (req, res) => {
    const info = db.prepare('DELETE FROM conversations WHERE id = ?').run(req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/conversations/:id/clear', (req, res) => {
    const row = db
      .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
      .get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    db.prepare('DELETE FROM messages WHERE conversation_id = ?').run(req.params.id);
    db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(utcIso(), req.params.id);
    const updated = db
      .prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?')
      .get(req.params.id) as Record<string, unknown>;
    res.json(hydrateConversation(updated));
  });

  app.get('/api/executions', (_req, res) => {
    res.json(listExecutions());
  });

  app.get('/api/executions/:id', (req, res) => {
    const found = listExecutions().find((e) => e.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Execution record not found.' });
      return;
    }
    res.json(found);
  });

  app.delete('/api/executions/:id', (req, res) => {
    const info = db.prepare('DELETE FROM executions WHERE id = ?').run(req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Execution record not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/tools/calculate', (req, res) => {
    const t0 = performance.now();
    const expression = String(req.body?.expression ?? '');
    try {
      const calc = safeEvaluateMath(expression);
      res.json({
        expression: expression.trim(),
        value: calc.value,
        formatted: calc.formatted,
        durationMs: Number((performance.now() - t0).toFixed(2)),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid calculation expression.' });
    }
  });

  app.post('/api/tools/search', async (req, res) => {
    const query = String(req.body?.query ?? '').trim();
    const maxResults = Number(req.body?.max_results ?? 5);
    if (!query) {
      res.status(400).json({ error: 'Search query cannot be empty.' });
      return;
    }
    try {
      const result = await runTavilySearch(query, maxResults);
      res.json(result);
    } catch (err) {
      const code = (err as Error & { statusCode?: number }).statusCode || 502;
      res.status(code).json({ error: sanitizeError(err instanceof Error ? err.message : err) });
    }
  });

  app.post('/api/tools/python', (req, res) => {
    const code = String(req.body?.code ?? '');
    const timeoutSeconds = Number(req.body?.timeoutSeconds ?? 15);
    if (!code.trim()) {
      res.status(400).json({ error: 'Python code cannot be empty.' });
      return;
    }
    try {
      const result = runPythonSandbox(code, timeoutSeconds);
      res.json(result);
    } catch (err) {
      const codeNum = (err as Error & { statusCode?: number }).statusCode || 503;
      res.status(codeNum).json({ error: sanitizeError(err instanceof Error ? err.message : err) });
    }
  });

  const handleChatSync: express.RequestHandler = async (req, res) => {
    const message = String(req.body?.message ?? '').trim();
    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const conversationId = String(req.body?.conversation_id || `conv-${crypto.randomBytes(5).toString('hex')}`);
    try {
      const result = await runGroqAgent({
        conversationId,
        message,
        settings: req.body?.settings,
      });
      res.json(result);
    } catch (err) {
      const codeNum = (err as Error & { statusCode?: number }).statusCode || 502;
      res.status(codeNum).json({ error: sanitizeError(err instanceof Error ? err.message : err) });
    }
  };

  const handleChatStream: express.RequestHandler = async (req, res) => {
    const message = String(req.body?.message ?? '').trim();
    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const conversationId = String(req.body?.conversation_id || `conv-${crypto.randomBytes(5).toString('hex')}`);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const writeSse = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await runGroqAgent({
        conversationId,
        message,
        settings: req.body?.settings,
        onEvent: (evt) => writeSse('event', evt),
      });
      writeSse('done', result);
    } catch (err) {
      writeSse('error', sanitizeError(err instanceof Error ? err.message : err));
    } finally {
      res.end();
    }
  };

  app.post('/api/agent/chat', handleChatSync);
  app.post('/api/agent/chat/stream', handleChatStream);
  app.post('/api/chat', handleChatSync);
  app.post('/api/chat/stream', handleChatStream);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgentX AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
