import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Calculator,
  Code2,
  Copy,
  ExternalLink,
  GitCompare,
  Globe,
  Layers,
  PanelRight,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import type { AgentSettings, ChatMessage, Conversation, ExecutionStep, ToolName } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface AgentWorkspaceViewProps {
  conversation: Conversation | null;
  settings: AgentSettings;
  isSending: boolean;
  liveEvents: ExecutionStep[];
  errorMessage: string | null;
  activityOpen: boolean;
  onToggleActivity: () => void;
  onSendMessage: (message: string) => Promise<void>;
  onStopGeneration: () => void;
  onNewChat: () => void;
  onRequestClearChat: () => void;
  activityPanelRef: React.RefObject<HTMLElement | null>;
}

const SUGGESTED_PROMPTS = [
  {
    icon: Globe,
    iconColor: 'text-primary-accent',
    prompt: 'Find the latest developments in artificial intelligence.',
    spanTwo: false,
  },
  {
    icon: Calculator,
    iconColor: 'text-secondary-accent',
    prompt: 'Calculate 987654 * 876543.',
    spanTwo: false,
  },
  {
    icon: Code2,
    iconColor: 'text-success',
    prompt: 'Write Python code to find all prime numbers between 1 and 100 and execute it.',
    spanTwo: false,
  },
  {
    icon: Layers,
    iconColor: 'text-primary-accent',
    prompt: "Search for India's population and calculate 5% of the population.",
    spanTwo: false,
  },
  {
    icon: GitCompare,
    iconColor: 'text-secondary-accent',
    prompt: 'Explain artificial intelligence in simple English.',
    spanTwo: true,
  },
];

function toolIcon(tool: ToolName) {
  if (tool === 'web_search') return <Globe className="w-3.5 h-3.5 text-primary-accent" aria-hidden="true" />;
  if (tool === 'calculator') return <Calculator className="w-3.5 h-3.5 text-secondary-accent" aria-hidden="true" />;
  return <Code2 className="w-3.5 h-3.5 text-success" aria-hidden="true" />;
}

export const AgentWorkspaceView: React.FC<AgentWorkspaceViewProps> = ({
  conversation,
  settings,
  isSending,
  liveEvents,
  errorMessage,
  activityOpen,
  onToggleActivity,
  onSendMessage,
  onStopGeneration,
  onNewChat,
  onRequestClearChat,
  activityPanelRef,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<string>('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const messages = conversation?.messages ?? [];
  const activitySteps = isSending && liveEvents.length > 0 ? liveEvents : conversation?.activitySteps ?? [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending, liveEvents.length]);

  const workspaceState: 'empty' | 'active' | 'thinking' | 'error' = isSending
    ? 'thinking'
    : errorMessage
    ? 'error'
    : messages.length === 0
    ? 'empty'
    : 'active';

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isSending) return;
    setLastSubmitted(trimmed);
    setInputValue('');
    await onSendMessage(trimmed);
  };

  const handleRetry = async () => {
    const lastUserMsg =
      lastSubmitted || [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    if (!lastUserMsg || isSending) return;
    await onSendMessage(lastUserMsg);
  };

  const handleCopy = (msg: ChatMessage) => {
    navigator.clipboard?.writeText(msg.content).catch(() => {});
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
  };

  const enabledToolLabels = [
    settings.toolsEnabled.web_search ? 'Web Search' : null,
    settings.toolsEnabled.calculator ? 'Calculator' : null,
    settings.toolsEnabled.python_sandbox ? 'Python Sandbox' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="flex-1 min-w-0 flex flex-col lg:flex-row">
      {/* Center: Main Chat Conversation */}
      <div className="flex-1 min-w-0 flex flex-col min-h-[calc(100vh-57px)] lg:min-h-screen">
        {/* Chat Header */}
        <header className="px-gutter-lg lg:px-gutter-xl py-gutter-md bg-surface-sidebar border-b border-outline-subtle flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <h1 className="font-headline text-headline-md text-on-surface whitespace-nowrap">AgentX AI</h1>
              <span
                role="status"
                className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${
                  workspaceState === 'thinking'
                    ? 'bg-running-container text-on-running-container'
                    : workspaceState === 'error'
                    ? 'bg-error-container text-on-error-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    workspaceState === 'thinking'
                      ? 'bg-running'
                      : workspaceState === 'error'
                      ? 'bg-error'
                      : 'bg-success'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {workspaceState === 'thinking'
                    ? 'Running'
                    : workspaceState === 'error'
                    ? 'Error'
                    : 'Ready'}
                </span>
              </span>
            </div>
            {conversation && (
              <span className="hidden sm:inline font-body text-body-sm text-on-surface-subtle truncate max-w-xs">
                {conversation.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-surface-elevated border border-outline text-on-surface font-label text-label-sm hover:border-primary-accent transition-colors duration-state-change whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={onRequestClearChat}
              disabled={messages.length === 0}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted font-label text-label-sm hover:text-on-surface hover:border-outline disabled:opacity-40 transition-colors duration-state-change whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={onToggleActivity}
              aria-expanded={activityOpen}
              aria-label="Toggle agent activity panel"
              className="hidden lg:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted font-label text-label-sm hover:text-on-surface hover:border-outline transition-colors duration-state-change whitespace-nowrap cursor-pointer"
            >
              <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Activity</span>
            </button>
          </div>
        </header>

        {/* Chat Body */}
        <main className="flex-1 flex flex-col justify-between p-gutter-lg lg:p-gutter-xl gap-gutter-lg max-w-4xl w-full mx-auto">
          {workspaceState === 'empty' ? (
            <section className="flex-1 flex flex-col items-center justify-center text-center gap-gutter-xl py-section">
              <div className="w-12 h-12 rounded-xl bg-primary-container text-on-primary-container border border-primary-accent/30 flex items-center justify-center">
                <Bot className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-sm max-w-lg">
                <h2 className="font-headline text-headline-lg text-on-surface">
                  What can I help you accomplish?
                </h2>
                <p className="font-body text-body-md text-on-surface-muted">
                  Give me a task. I&apos;ll decide which tools to use and execute it.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md w-full max-w-2xl text-left">
                {SUGGESTED_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.prompt}
                      type="button"
                      onClick={() => {
                        setInputValue(item.prompt);
                        inputRef.current?.focus();
                      }}
                      className={`bg-surface-card border border-outline-subtle rounded-lg p-gutter-md hover:bg-surface-elevated hover:border-outline transition-colors duration-state-change flex items-start gap-gutter-sm cursor-pointer ${
                        item.spanTwo ? 'sm:col-span-2' : ''
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${item.iconColor} shrink-0 mt-0.5`} aria-hidden="true" />
                      <span className="font-body text-body-sm text-on-surface">{item.prompt}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="flex-1 flex flex-col gap-gutter-lg overflow-y-auto">
              {messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-xl bg-primary-container border border-primary-accent/30 rounded-xl px-gutter-lg py-gutter-md flex flex-col gap-gutter-xs">
                      <p className="font-body text-body-md text-on-surface whitespace-pre-wrap">{msg.content}</p>
                      <span className="font-mono text-mono-sm text-on-surface-muted self-end tabular-nums">
                        {msg.timestamp}
                      </span>
                    </div>
                  </div>
                ) : (
                  <article
                    key={msg.id}
                    className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <header className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-sm border-b border-outline-subtle">
                      <div className="flex items-center gap-gutter-sm">
                        <div className="w-7 h-7 rounded bg-primary text-on-primary flex items-center justify-center">
                          <Bot className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="font-title text-title-md text-on-surface">AgentX AI</span>
                        <span className="font-mono text-mono-sm text-on-surface-subtle tabular-nums">
                          {msg.timestamp}
                          {msg.durationSec !== undefined ? ` · ${msg.durationSec}s` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg)}
                          aria-label="Copy response"
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted hover:text-on-surface font-label text-label-sm cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleRetry}
                          aria-label="Retry response"
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted hover:text-on-surface font-label text-label-sm cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      </div>
                    </header>

                    {/* Tool Execution References */}
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        {msg.toolCalls.map((tc, idx) => (
                          <span
                            key={`${tc.tool}-${idx}`}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-elevated border border-outline-subtle font-mono text-mono-sm text-on-surface-muted"
                          >
                            {toolIcon(tc.tool)}
                            <span>
                              {tc.tool} ({tc.durationSec.toFixed(2)}s)
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Markdown + Syntax Highlighted Content */}
                    <MarkdownRenderer content={msg.content} />

                    {/* Grounding Sources */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="pt-gutter-sm border-t border-outline-subtle flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface-subtle">Sources</span>
                        <div className="flex flex-wrap gap-gutter-sm">
                          {msg.sources.slice(0, 5).map((src) => {
                            const safeUrl =
                              src.url.startsWith('https://') || src.url.startsWith('http://')
                                ? src.url
                                : '#';
                            return (
                              <a
                                key={src.url}
                                href={safeUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface border border-outline-subtle font-body text-body-sm text-on-primary-container hover:border-primary-accent"
                              >
                                <span className="truncate max-w-48">{src.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                ),
              )}

              {/* Live Streaming / Thinking State */}
              {isSending && (
                <article className="bg-surface-card border border-running/40 rounded-xl p-gutter-lg flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="w-2.5 h-2.5 rounded-full bg-running animate-pulse" aria-hidden="true" />
                      <span className="font-title text-title-md text-on-surface">
                        Agent is executing...
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-running tabular-nums">
                      {liveEvents.length > 0 ? liveEvents[liveEvents.length - 1].title : 'Streaming'}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {liveEvents.length > 0
                      ? liveEvents[liveEvents.length - 1].summary
                      : 'Evaluating prompt via LangGraph + Groq LLM...'}
                  </p>
                </article>
              )}

              {/* Recoverable Error State */}
              {errorMessage && !isSending && (
                <article
                  role="alert"
                  className="bg-error-container/30 border border-error rounded-xl p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <div className="flex items-start gap-gutter-md">
                    <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex flex-col gap-gutter-xs flex-1">
                      <h3 className="font-title text-title-md text-on-surface">Agent Execution Error</h3>
                      <p className="font-body text-body-sm text-on-error-container">{errorMessage}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-error text-on-error font-label text-label-sm cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retry Request</span>
                    </button>
                  </div>
                </article>
              )}
              <div ref={bottomRef} />
            </section>
          )}

          {/* Message Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="bg-surface-card border border-outline rounded-xl p-gutter-md flex flex-col gap-gutter-sm"
          >
            <textarea
              ref={inputRef}
              rows={2}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ask AgentX AI to research, calculate, or run Python... (Enter to send, Shift+Enter for new line)"
              className="w-full bg-transparent border-0 resize-none font-body text-body-md text-on-surface placeholder:text-on-surface-subtle focus:ring-0 focus:outline-none p-gutter-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-xs border-t border-outline-subtle">
              <div className="flex items-center gap-gutter-sm">
                <span className="font-label text-label-sm text-on-surface-subtle">
                  Tools enabled: {enabledToolLabels || 'None (LLM direct)'}
                </span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                {isSending && (
                  <button
                    type="button"
                    onClick={onStopGeneration}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-error-container text-on-error-container border border-error font-label text-label-sm cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Stop Generation</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSending || !inputValue.trim()}
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-state-change cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </div>
            </div>
          </form>
        </main>
      </div>

      {/* Right Panel: Real-Time Agent Activity & Tool Execution */}
      {activityOpen && (
        <aside
          ref={activityPanelRef as React.RefObject<HTMLElement>}
          className="w-full lg:w-96 bg-surface-sidebar border-t lg:border-t-0 lg:border-l border-outline-subtle flex flex-col shrink-0"
        >
          <div className="px-gutter-lg py-gutter-md border-b border-outline-subtle flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <Activity className="w-4 h-4 text-primary-accent" aria-hidden="true" />
              <h2 className="font-title text-title-md text-on-surface">Agent Activity</h2>
            </div>
            <span className="font-mono text-mono-sm text-on-surface-subtle tabular-nums">
              {activitySteps.length} Events · {(conversation?.activityDurationSec ?? 0).toFixed(2)}s
            </span>
          </div>

          <div className="p-gutter-lg flex flex-col gap-gutter-md overflow-y-auto">
            {activitySteps.length === 0 ? (
              <div className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-md font-body text-body-sm text-on-surface-muted">
                Submit a task to stream real-time backend execution events here.
              </div>
            ) : (
              activitySteps.map((step, index) => {
                const defaultOpen =
                  settings.autoExpandActivity &&
                  (index >= activitySteps.length - 3 || step.status === 'Failed');
                const badgeClass =
                  step.status === 'Failed'
                    ? 'bg-error-container text-on-error-container'
                    : step.status === 'Running'
                    ? 'bg-running-container text-on-running-container'
                    : 'bg-success-container text-on-success-container';

                return (
                  <details
                    key={step.id}
                    open={defaultOpen}
                    className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-md"
                  >
                    <summary className="flex items-center justify-between gap-gutter-sm cursor-pointer list-none">
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        <div className="flex items-center gap-gutter-sm">
                          <span className="font-mono text-mono-sm text-on-surface-subtle">
                            {step.stepLabel}
                          </span>
                          <span className="font-label text-label-sm text-on-surface truncate">
                            {step.title}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-on-surface-muted">
                          {step.summary}
                        </span>
                      </div>
                      <span
                        className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${badgeClass}`}
                      >
                        {step.durationLabel}
                      </span>
                    </summary>
                    <div className="mt-gutter-md pt-gutter-sm border-t border-outline-subtle flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm text-on-surface-subtle">
                        {step.detailLabel || step.timestamp}
                      </span>
                      {step.payload !== undefined && (
                        <pre className="bg-surface p-gutter-sm rounded font-mono text-mono-sm text-on-surface-muted overflow-x-auto">
                          {typeof step.payload === 'string'
                            ? step.payload
                            : JSON.stringify(step.payload, null, 2)}
                        </pre>
                      )}
                    </div>
                  </details>
                );
              })
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
