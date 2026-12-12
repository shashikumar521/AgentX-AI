import React, { useEffect, useState } from 'react';
import { Calculator, Code2, Equal, ExternalLink, Globe, Play, Search } from 'lucide-react';
import type { SearchResultItem, ToolInfo } from '../types';

interface ToolsViewProps {
  toolTimeoutSeconds: number;
}

export const ToolsView: React.FC<ToolsViewProps> = ({ toolTimeoutSeconds }) => {
  const [toolMeta, setToolMeta] = useState<Record<string, ToolInfo>>({});

  // Web Search state
  const [searchQuery, setSearchQuery] = useState('Latest developments in LangGraph multi-agent orchestration');
  const [searchStatus, setSearchStatus] = useState<string>('Available');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchSummary, setSearchSummary] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchDurationMs, setSearchDurationMs] = useState<number | null>(null);

  // Calculator state
  const [calcExpr, setCalcExpr] = useState('sqrt(144) + 5% of 1000');
  const [calcResult, setCalcResult] = useState<string | null>(null);
  const [calcDuration, setCalcDuration] = useState<string>('Ready');
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcHistory, setCalcHistory] = useState<string[]>([]);

  // Python Sandbox state
  const [pyCode, setPyCode] = useState(
    `def primes_up_to(n):\n    return [x for x in range(2, n + 1) if all(x % d != 0 for d in range(2, int(x**0.5) + 1))]\n\nprint(primes_up_to(30))`,
  );
  const [pyStatus, setPyStatus] = useState<string>('Restricted Subprocess Ready');
  const [pyOutput, setPyOutput] = useState<{
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/tools')
      .then((res) => (res.ok ? res.json() : []))
      .then((items: ToolInfo[]) => {
        if (!active || !Array.isArray(items)) return;
        const map: Record<string, ToolInfo> = {};
        for (const item of items) {
          map[item.id] = item;
        }
        setToolMeta(map);
        if (map.web_search?.status) setSearchStatus(map.web_search.status);
        if (map.python_sandbox?.status) setPyStatus(map.python_sandbox.status);
      })
      .catch(() => {
        // Keep defaults if transient network error
      });
    return () => {
      active = false;
    };
  }, []);

  const runSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchStatus('Running');
    setSearchError(null);
    try {
      const res = await fetch('/api/tools/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.detail || `HTTP ${res.status}`);
      }
      setSearchSummary(data.summary || null);
      setSearchResults(data.results || []);
      setSearchDurationMs(data.execution_duration_ms ?? null);
      setSearchStatus('Available');
    } catch (err) {
      setSearchStatus('Failed');
      setSearchError(
        err instanceof Error ? err.message : 'Live search failed. Check backend API and TAVILY_API_KEY.',
      );
    }
  };

  const runCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalcError(null);
    try {
      const res = await fetch('/api/tools/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expression: calcExpr }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.detail || 'Invalid calculation expression.');
      }
      setCalcResult(data.formatted);
      setCalcDuration(`${data.durationMs}ms`);
      setCalcHistory((prev) => [`${calcExpr.trim()} = ${data.formatted}`, ...prev].slice(0, 10));
    } catch (err) {
      setCalcError(
        err instanceof Error ? err.message : 'Invalid calculation expression. Use numbers and +, -, *, /, %, ( ).',
      );
    }
  };

  const runPython = async () => {
    setPyStatus('Running');
    try {
      const res = await fetch('/api/tools/python', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: pyCode, timeoutSeconds: toolTimeoutSeconds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPyStatus(res.status === 503 ? 'Sandbox Unavailable' : 'Failed');
        setPyOutput({
          stdout: '',
          stderr: data.error || data.detail || `HTTP ${res.status}`,
          exitCode: 1,
          durationMs: 0,
        });
        return;
      }
      setPyOutput(data);
      setPyStatus(data.exitCode === 0 ? 'Completed' : 'Failed');
    } catch (err) {
      setPyStatus('Failed');
      setPyOutput({
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Sandbox API unavailable (/api/tools/python).',
        exitCode: 1,
        durationMs: 0,
      });
    }
  };

  const searchBadgeClass =
    searchStatus === 'Running'
      ? 'bg-running-container text-on-running-container'
      : searchStatus.includes('Unavailable') || searchStatus === 'Failed'
      ? 'bg-error-container text-on-error-container'
      : 'bg-success-container text-on-success-container';

  const pyBadgeClass =
    pyStatus === 'Running'
      ? 'bg-running-container text-on-running-container'
      : pyStatus.includes('Unavailable') || pyStatus === 'Failed'
      ? 'bg-error-container text-on-error-container'
      : 'bg-success-container text-on-success-container';

  return (
    <main className="flex-1 min-w-0 px-gutter-lg py-gutter-xl lg:px-section lg:py-section">
      <div className="max-w-5xl mx-auto flex flex-col gap-section">
        <header className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Tool Explorer</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            Inspect and test the three tools available to AgentX AI.
          </p>
        </header>

        {/* TOOL 1: WEB SEARCH */}
        <article className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">Web Search (Tavily)</h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Search the internet for current information and retrieve relevant grounded sources.
                </p>
              </div>
            </div>
            <span className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm ${searchBadgeClass}`}>
              {searchStatus}
            </span>
          </header>

          <form onSubmit={runSearch} className="flex flex-col sm:flex-row gap-gutter-sm">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Enter search query..."
              className="flex-1 rounded bg-surface-elevated border border-outline px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface placeholder:text-on-surface-subtle focus:border-primary-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <button
              type="submit"
              disabled={searchStatus === 'Running'}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Try Tool</span>
            </button>
          </form>

          {searchStatus === 'Running' && (
            <div className="bg-surface border border-running/40 rounded-lg p-gutter-md flex items-center justify-between gap-gutter-md">
              <span className="font-body text-body-sm text-running">Querying live Tavily web search...</span>
              <span className="font-mono text-mono-sm text-running">Running</span>
            </div>
          )}

          {searchStatus !== 'Running' && !searchError && (
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-on-surface-subtle">Search Output</span>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {searchDurationMs !== null ? `${searchDurationMs}ms` : 'Awaiting query'}
                </span>
              </div>
              {searchSummary ? (
                <div className="flex flex-col gap-gutter-md">
                  <p className="font-body text-body-sm text-on-surface whitespace-pre-line">{searchSummary}</p>
                  {searchResults.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      {searchResults.slice(0, 6).map((item) => {
                        const safeUrl =
                          item.source_url.startsWith('https://') || item.source_url.startsWith('http://')
                            ? item.source_url
                            : '#';
                        return (
                          <a
                            key={item.source_url}
                            href={safeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-surface-elevated border border-outline-subtle hover:border-primary-accent rounded-lg p-gutter-sm flex items-center justify-between gap-gutter-sm"
                          >
                            <div className="min-w-0">
                              <div className="font-label text-label-sm text-on-surface truncate">
                                {item.source_title}
                              </div>
                              <div className="font-mono text-mono-sm text-on-surface-subtle truncate">
                                {item.website_name}
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-on-surface-muted shrink-0" aria-hidden="true" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <p className="font-body text-body-sm text-on-surface-muted">
                  Run a query above to retrieve source titles, website names, URLs, and snippets from POST /api/tools/search.
                </p>
              )}
            </div>
          )}

          {searchError && (
            <div
              role="alert"
              className="bg-error-container/30 border border-error rounded-lg p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
            >
              <span className="font-body text-body-sm text-on-error-container">{searchError}</span>
              <button
                type="button"
                onClick={() => runSearch()}
                className="px-gutter-md py-gutter-xs rounded bg-error text-on-error font-label text-label-sm cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <details className="border-t border-outline-subtle pt-gutter-md">
            <summary className="cursor-pointer font-label text-label-sm text-on-surface-muted hover:text-on-surface">
              Expand tool schema &amp; result fields
            </summary>
            <div className="mt-gutter-md bg-surface border border-outline-subtle rounded-lg p-gutter-md font-mono text-mono-sm text-on-surface-muted">
              Fields returned: source_title, website_name, source_url, relevant_snippets[], execution_duration_ms
            </div>
          </details>
        </article>

        {/* TOOL 2: CALCULATOR */}
        <article className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <Calculator className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">Calculator</h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Perform accurate mathematical calculations using a safe AST expression parser.
                </p>
              </div>
            </div>
            <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">
              {toolMeta.calculator?.status || 'Available'}
            </span>
          </header>

          <form onSubmit={runCalculate} className="flex flex-col sm:flex-row gap-gutter-sm">
            <input
              type="text"
              value={calcExpr}
              onChange={(e) => setCalcExpr(e.target.value)}
              placeholder="e.g. 987654 * 876543 or 5% of 1450935791"
              className="flex-1 rounded bg-surface-elevated border border-outline px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface placeholder:text-on-surface-subtle focus:border-primary-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent cursor-pointer whitespace-nowrap"
            >
              <Equal className="w-4 h-4" aria-hidden="true" />
              <span>Calculate</span>
            </button>
          </form>

          {!calcError ? (
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-on-surface-subtle">Calculation Result</span>
                <span className="font-mono text-headline-md text-on-surface tabular-nums">
                  {calcResult ?? 'Click Calculate to run'}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-success tabular-nums">{calcDuration}</span>
            </div>
          ) : (
            <div
              role="alert"
              className="bg-error-container/30 border border-error rounded-lg p-gutter-md font-body text-body-sm text-on-error-container"
            >
              {calcError}
            </div>
          )}

          <details className="border-t border-outline-subtle pt-gutter-md" open>
            <summary className="cursor-pointer font-label text-label-sm text-on-surface-muted hover:text-on-surface">
              Expression History
            </summary>
            {calcHistory.length > 0 ? (
              <ul className="mt-gutter-sm flex flex-col gap-gutter-xs font-mono text-mono-sm text-on-surface-muted tabular-nums">
                {calcHistory.map((item, idx) => (
                  <li key={`${item}-${idx}`}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-gutter-sm font-body text-body-sm text-on-surface-subtle">
                No expressions evaluated in this session yet.
              </p>
            )}
          </details>
        </article>

        {/* TOOL 3: PYTHON EXECUTION */}
        <article className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <Code2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Python Execution (Isolated Docker Sandbox)
                </h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Execute Python programs inside a network-disabled container with strict memory, CPU, and timeout limits.
                </p>
              </div>
            </div>
            <span className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm ${pyBadgeClass}`}>
              {pyStatus}
            </span>
          </header>

          {toolMeta.python_sandbox && !toolMeta.python_sandbox.available && toolMeta.python_sandbox.reason && (
            <div className="bg-surface border border-warning/40 rounded-lg px-gutter-md py-gutter-sm font-body text-body-sm text-warning">
              {toolMeta.python_sandbox.reason}
            </div>
          )}

          <div className="flex flex-col gap-gutter-sm">
            <textarea
              rows={5}
              value={pyCode}
              onChange={(e) => setPyCode(e.target.value)}
              className="w-full rounded-lg bg-surface border border-outline p-gutter-md font-mono text-mono-sm text-on-surface focus:border-primary-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <span className="font-label text-label-sm text-on-surface-subtle">
                Executes via POST /api/tools/python in Docker sandbox ({toolTimeoutSeconds}s timeout)
              </span>
              <button
                type="button"
                onClick={runPython}
                disabled={pyStatus === 'Running'}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Run Python</span>
              </button>
            </div>
          </div>

          {pyOutput && (
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-on-surface-subtle">
                  Standard Output / Error (Exit {pyOutput.exitCode})
                </span>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {pyOutput.durationMs}ms
                </span>
              </div>
              {pyOutput.stdout && (
                <pre className="font-mono text-mono-sm text-on-success-container overflow-x-auto whitespace-pre-wrap">
                  {pyOutput.stdout}
                </pre>
              )}
              {pyOutput.stderr && (
                <pre className="font-mono text-mono-sm text-on-error-container overflow-x-auto whitespace-pre-wrap">
                  {pyOutput.stderr}
                </pre>
              )}
              {!pyOutput.stdout && !pyOutput.stderr && (
                <span className="font-mono text-mono-sm text-on-surface-subtle">(no output)</span>
              )}
            </div>
          )}
        </article>
      </div>
    </main>
  );
};
