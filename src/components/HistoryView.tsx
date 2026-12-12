import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History, Search, Trash2, X } from 'lucide-react';
import type { ExecutionRecord, NavPage } from '../types';

interface HistoryViewProps {
  records: ExecutionRecord[];
  onOpenConversation: (convId: string) => void;
  onDeleteExecution: (record: ExecutionRecord) => void;
  onNavigate: (page: NavPage) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  onOpenConversation,
  onDeleteExecution,
  onNavigate,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeFilter, setActiveFilter] = useState<'all' | 'Successful' | 'Failed' | 'Running'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [forceEmpty, setForceEmpty] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [inspectItem, setInspectItem] = useState<ExecutionRecord | null>(null);

  const inspectParam = searchParams.get('inspect');
  useEffect(() => {
    if (!inspectParam) return;
    const match = records.find((r) => r.id === inspectParam);
    if (match) {
      setInspectItem(match);
    }
  }, [inspectParam, records]);

  const closeInspector = () => {
    setInspectItem(null);
    if (searchParams.has('inspect')) {
      const next = new URLSearchParams(searchParams);
      next.delete('inspect');
      setSearchParams(next, { replace: true });
    }
  };

  const filtered = forceEmpty
    ? []
    : records.filter((r) => {
        const matchStatus = activeFilter === 'all' || r.status === activeFilter;
        const q = searchQuery.toLowerCase();
        const matchSearch = r.task.toLowerCase().includes(q) || r.tools.toLowerCase().includes(q);
        return matchStatus && matchSearch;
      });

  const badgeClass = (status: ExecutionRecord['status']) => {
    if (status === 'Successful') return 'bg-success-container text-on-success-container';
    if (status === 'Failed') return 'bg-error-container text-on-error-container';
    return 'bg-running-container text-on-running-container';
  };

  return (
    <main className="flex-1 min-w-0 px-gutter-lg py-gutter-xl lg:px-section lg:py-section">
      <div className="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">Execution History</h1>
            <p className="font-body text-body-md text-on-surface-muted">
              Audit multi-step agent runs, tool inputs/outputs, and error traces from /api/executions.
            </p>
          </div>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setForceEmpty((prev) => !prev)}
              className="px-gutter-md py-gutter-xs rounded bg-surface-elevated border border-outline font-label text-label-sm text-on-surface-muted hover:text-on-surface cursor-pointer whitespace-nowrap"
            >
              {forceEmpty ? 'Show Records' : 'Toggle Empty State'}
            </button>
          </div>
        </header>

        {/* Search & Status Filters */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-gutter-md">
          <div
            className="flex flex-wrap items-center gap-gutter-xs bg-surface-card p-gutter-xs rounded-lg border border-outline-subtle"
            role="tablist"
            aria-label="Filter execution status"
          >
            {(['all', 'Successful', 'Failed', 'Running'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeFilter === tab}
                onClick={() => setActiveFilter(tab)}
                className={`px-gutter-md py-gutter-xs rounded font-label text-label-sm cursor-pointer ${
                  activeFilter === tab
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {tab === 'all' ? 'All' : tab}
              </button>
            ))}
          </div>

          <div className="relative flex items-center w-full md:w-80">
            <span
              aria-hidden="true"
              className="absolute left-gutter-md text-on-surface-subtle pointer-events-none flex items-center"
            >
              <Search className="w-4 h-4" />
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks or tools..."
              className="w-full rounded-lg bg-surface-elevated border border-outline pl-9 pr-gutter-md py-gutter-sm font-body text-body-sm text-on-surface placeholder:text-on-surface-subtle focus:border-primary-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </div>
        </div>

        {/* Execution Table */}
        {filtered.length > 0 ? (
          <div className="bg-surface-card border border-outline-subtle rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-elevated border-b border-outline-subtle">
                  <tr>
                    <th scope="col" className="px-gutter-lg py-gutter-md font-label text-label-sm text-on-surface-muted">
                      Task
                    </th>
                    <th scope="col" className="px-gutter-lg py-gutter-md font-label text-label-sm text-on-surface-muted">
                      Tools Used
                    </th>
                    <th scope="col" className="px-gutter-lg py-gutter-md font-label text-label-sm text-on-surface-muted">
                      Tool Calls
                    </th>
                    <th scope="col" className="px-gutter-lg py-gutter-md font-label text-label-sm text-on-surface-muted">
                      Status
                    </th>
                    <th scope="col" className="px-gutter-lg py-gutter-md font-label text-label-sm text-on-surface-muted">
                      Date &amp; Time
                    </th>
                    <th scope="col" className="px-gutter-lg py-gutter-md font-label text-label-sm text-on-surface-muted">
                      Duration
                    </th>
                    <th scope="col" className="px-gutter-lg py-gutter-md font-label text-label-sm text-on-surface-muted">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-subtle">
                  {filtered.map((r) => {
                    const isExpanded = Boolean(expandedIds[r.id]);
                    return (
                      <React.Fragment key={r.id}>
                        <tr className="hover:bg-surface-elevated transition-colors duration-state-change">
                          <td className="px-gutter-lg py-gutter-md font-body text-body-md text-on-surface max-w-xs truncate" title={r.task}>
                            {r.task}
                          </td>
                          <td className="px-gutter-lg py-gutter-md font-mono text-mono-sm text-on-surface-muted">
                            {r.tools}
                          </td>
                          <td className="px-gutter-lg py-gutter-md font-mono text-mono-sm text-on-surface tabular-nums">
                            {r.calls}
                          </td>
                          <td className="px-gutter-lg py-gutter-md">
                            <span
                              className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm ${badgeClass(
                                r.status,
                              )}`}
                            >
                              {r.status}
                            </span>
                          </td>
                          <td className="px-gutter-lg py-gutter-md font-mono text-mono-sm text-on-surface-muted tabular-nums whitespace-nowrap">
                            {r.datetime}
                          </td>
                          <td className="px-gutter-lg py-gutter-md font-mono text-mono-sm text-on-surface-muted tabular-nums whitespace-nowrap">
                            {r.duration}
                          </td>
                          <td className="px-gutter-lg py-gutter-md">
                            <div className="flex items-center gap-gutter-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedIds((prev) => ({ ...prev, [r.id]: !prev[r.id] }))
                                }
                                className="px-gutter-sm py-gutter-xs rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted hover:text-on-surface font-label text-label-sm cursor-pointer"
                              >
                                Details
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspectItem(r)}
                                className="px-gutter-sm py-gutter-xs rounded bg-surface-elevated border border-outline text-on-surface font-label text-label-sm hover:border-primary-accent cursor-pointer"
                              >
                                Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteExecution(r)}
                                aria-label={`Delete execution ${r.task}`}
                                className="p-1.5 rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted hover:text-error hover:border-error cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-surface">
                            <td colSpan={7} className="px-gutter-lg py-gutter-md">
                              <div className="flex flex-col gap-gutter-sm">
                                {r.errorMessage && (
                                  <div className="rounded-lg bg-error-container/30 border border-error/40 px-gutter-md py-gutter-xs font-mono text-mono-sm text-error">
                                    Error: {r.errorMessage}
                                  </div>
                                )}
                                {r.toolLogs && r.toolLogs.length > 0 && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                                    {r.toolLogs.map((log) => (
                                      <div
                                        key={log.id}
                                        className="rounded-lg bg-surface-card border border-outline-subtle p-gutter-sm flex flex-col gap-1"
                                      >
                                        <div className="flex items-center justify-between gap-gutter-sm">
                                          <span className="font-mono text-mono-sm text-primary-accent">
                                            #{log.stepOrder} · {log.toolName}
                                          </span>
                                          <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                                            {log.status} · {log.durationMs}ms
                                          </span>
                                        </div>
                                        <p className="font-mono text-mono-sm text-on-surface-muted truncate">
                                          In: {JSON.stringify(log.toolInput)}
                                        </p>
                                        <p className="font-mono text-mono-sm text-on-surface-subtle truncate">
                                          Out: {log.errorMessage ? log.errorMessage : JSON.stringify(log.toolOutput)}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                <pre className="font-mono text-mono-sm text-on-surface-muted overflow-x-auto">
                                  {JSON.stringify(r.payload, null, 2)}
                                </pre>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <section className="bg-surface-card border border-outline-subtle rounded-xl p-section flex flex-col items-center justify-center text-center gap-gutter-md">
            <div className="w-11 h-11 rounded-full bg-surface-elevated border border-outline flex items-center justify-center text-on-surface-muted">
              <History className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-headline text-headline-md text-on-surface">No executions found</h2>
            <p className="font-body text-body-sm text-on-surface-muted max-w-md">
              No agent runs match the active filter, or no tasks have been recorded yet.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent cursor-pointer"
            >
              Start a Task
            </button>
          </section>
        )}
      </div>

      {/* Execution Inspector Modal */}
      {inspectItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inspect-title"
          className="fixed inset-0 z-50 bg-surface/80 flex items-center justify-center p-gutter-lg"
        >
          <div className="bg-surface-card border border-outline rounded-xl max-w-2xl w-full p-gutter-xl flex flex-col gap-gutter-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-gutter-md">
              <div>
                <h3 id="inspect-title" className="font-headline text-headline-md text-on-surface">
                  Execution Details
                </h3>
                <p className="font-body text-body-sm text-on-surface-muted">{inspectItem.task}</p>
              </div>
              <button
                type="button"
                onClick={closeInspector}
                aria-label="Close execution details"
                className="w-8 h-8 rounded bg-surface-elevated text-on-surface-muted hover:text-on-surface flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {inspectItem.errorMessage && (
              <div className="rounded-lg bg-error-container/30 border border-error/40 px-gutter-md py-gutter-sm font-mono text-mono-sm text-error">
                {inspectItem.errorMessage}
              </div>
            )}
            {inspectItem.toolLogs && inspectItem.toolLogs.length > 0 && (
              <div className="flex flex-col gap-gutter-xs">
                <h4 className="font-label text-label-sm text-on-surface-muted">
                  Tool Execution Logs ({inspectItem.toolLogs.length})
                </h4>
                <div className="flex flex-col gap-gutter-xs">
                  {inspectItem.toolLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg bg-surface border border-outline-subtle p-gutter-sm flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-mono text-mono-sm text-primary-accent">
                          Step {log.stepOrder} · {log.toolName}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                          {log.status} · {log.durationMs}ms
                        </span>
                      </div>
                      <pre className="font-mono text-mono-sm text-on-surface-muted overflow-x-auto">
                        Input: {JSON.stringify(log.toolInput)}
                      </pre>
                      <pre className="font-mono text-mono-sm text-on-surface-subtle overflow-x-auto max-h-28">
                        {log.errorMessage ? `Error: ${log.errorMessage}` : `Output: ${JSON.stringify(log.toolOutput)}`}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <pre className="bg-surface border border-outline-subtle rounded-lg p-gutter-md font-mono text-mono-sm text-on-surface-muted overflow-x-auto max-h-80">
              {JSON.stringify(inspectItem.payload, null, 2)}
            </pre>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  const convId = inspectItem.conversationId;
                  closeInspector();
                  onOpenConversation(convId);
                }}
                className="px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent cursor-pointer"
              >
                Open Original Conversation
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
