import React, { useState } from 'react';
import {
  Activity,
  Calculator,
  CheckCircle2,
  Code2,
  Cpu,
  GitBranch,
  Globe,
  Layers,
  Play,
  Radio,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { HealthStatus, NavPage } from '../types';

interface DashboardViewProps {
  health: HealthStatus | null;
  healthLoading: boolean;
  onNavigate: (page: NavPage) => void;
  onLaunchPrompt: (prompt: string) => void;
}

const PREVIEW_SCENARIOS = {
  india: {
    prompt: '"Research India\'s population and calculate 5% of it."',
    rawPrompt: "Research India's population and calculate 5% of it.",
    s1: 'web_search · India population',
    s2: 'calculator · 5% of population',
  },
  fx: {
    prompt: '"Find USD to INR exchange rate and calculate 250 USD."',
    rawPrompt: 'Find the latest USD to INR exchange rate and calculate the value of 250 USD.',
    s1: 'web_search · USD to INR rate',
    s2: 'calculator · 250 * rate',
  },
} as const;

export const DashboardView: React.FC<DashboardViewProps> = ({
  health,
  healthLoading,
  onNavigate,
  onLaunchPrompt,
}) => {
  const [scenario, setScenario] = useState<'india' | 'fx'>('india');
  const [imgFailed, setImgFailed] = useState(false);

  const activeScenario = PREVIEW_SCENARIOS[scenario];

  const statusBadge = (() => {
    if (!health) {
      return {
        label: 'Offline',
        cls: 'bg-error-container text-on-error-container',
        iconCls: 'text-error',
      };
    }
    if (health.status === 'online') {
      return {
        label: 'Online',
        cls: 'bg-success-container text-on-success-container',
        iconCls: 'text-success',
      };
    }
    if (health.status === 'degraded') {
      return {
        label: 'Degraded',
        cls: 'bg-warning-container text-on-warning-container',
        iconCls: 'text-warning',
      };
    }
    return {
      label: 'Offline',
      cls: 'bg-error-container text-on-error-container',
      iconCls: 'text-error',
    };
  })();

  return (
    <main className="flex-1 min-w-0 px-gutter-lg py-gutter-xl lg:px-section lg:py-section">
      <div className="max-w-6xl mx-auto flex flex-col gap-section">
        {/* Hero Section */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl lg:p-section">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <div className="inline-flex items-center gap-gutter-sm self-start px-gutter-md py-gutter-xs rounded-full bg-surface-elevated border border-outline">
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.status === 'online'
                      ? 'bg-success'
                      : health?.status === 'degraded'
                      ? 'bg-warning'
                      : 'bg-error'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-label text-label-sm text-on-surface-muted">
                  LangGraph + LangChain Autonomous Engine
                </span>
              </div>
              <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
                Your AI Agent. Beyond Conversations.
              </h1>
              <p className="font-body text-body-md text-on-surface-muted max-w-prose text-pretty">
                An intelligent agent that thinks, searches, calculates, and executes tasks using powerful tools.
              </p>
              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('agent')}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-accent transition-colors duration-state-change cursor-pointer"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Start Building</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tools')}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded bg-surface-elevated text-on-surface border border-outline font-label text-label-lg hover:border-primary-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-accent transition-colors duration-state-change cursor-pointer"
                >
                  <Wrench className="w-4 h-4" aria-hidden="true" />
                  <span>Explore Tools</span>
                </button>
              </div>
            </div>

            {/* Hero Visual + Quick Launch Scenarios */}
            <div className="lg:col-span-5 flex flex-col gap-gutter-md">
              <div className="rounded-lg overflow-hidden border border-outline-subtle bg-surface">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/agentx_hero_node_1797097387458.jpg"
                    alt="AgentX AI autonomous node orchestration network"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-44 object-cover"
                  />
                ) : (
                  <div className="w-full h-44 bg-gradient-to-br from-primary-container via-surface-elevated to-surface flex flex-col items-center justify-center gap-gutter-xs p-gutter-md">
                    <Cpu className="w-8 h-8 text-primary-accent" aria-hidden="true" />
                    <span className="font-mono text-mono-sm text-on-surface-muted">
                      Autonomous Node Orchestration
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">Multi-Step Task Launcher</span>
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => setScenario('india')}
                      className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm cursor-pointer ${
                        scenario === 'india'
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-elevated text-on-surface-muted hover:text-on-surface'
                      }`}
                    >
                      India 5%
                    </button>
                    <button
                      type="button"
                      onClick={() => setScenario('fx')}
                      className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm cursor-pointer ${
                        scenario === 'fx'
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-elevated text-on-surface-muted hover:text-on-surface'
                      }`}
                    >
                      USD→INR
                    </button>
                  </div>
                </div>

                <div className="bg-surface-elevated rounded px-gutter-md py-gutter-sm border border-outline-subtle flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-body-sm text-on-surface">{activeScenario.prompt}</span>
                  <button
                    type="button"
                    onClick={() => onLaunchPrompt(activeScenario.rawPrompt)}
                    className="shrink-0 inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-primary-container text-on-primary-container font-label text-label-sm hover:bg-primary hover:text-on-primary transition-colors duration-state-change cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Run</span>
                  </button>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between text-label-sm px-gutter-sm py-gutter-xs rounded bg-surface-card border border-outline-subtle">
                    <span className="flex items-center gap-gutter-sm text-on-surface">
                      <Globe className="w-3.5 h-3.5 text-on-primary-container" aria-hidden="true" />
                      <span className="font-mono text-mono-sm">{activeScenario.s1}</span>
                    </span>
                    <span className="font-label text-label-sm text-on-surface-subtle">Step 1</span>
                  </div>
                  <div className="flex items-center justify-between text-label-sm px-gutter-sm py-gutter-xs rounded bg-surface-card border border-outline-subtle">
                    <span className="flex items-center gap-gutter-sm text-on-surface">
                      <Calculator className="w-3.5 h-3.5 text-secondary-accent" aria-hidden="true" />
                      <span className="font-mono text-mono-sm">{activeScenario.s2}</span>
                    </span>
                    <span className="font-label text-label-sm text-on-surface-subtle">Step 2</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* System Overview / Live Telemetry */}
        <section aria-labelledby="stats-heading" className="flex flex-col gap-gutter-lg">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="stats-heading" className="font-headline text-headline-md text-on-surface">
                System Overview
              </h2>
              <span className="font-label text-label-sm text-on-surface-subtle">
                Live telemetry from /api/health &amp; /api/executions
              </span>
            </div>
          </div>

          {healthLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-lg flex flex-col gap-gutter-md animate-pulse"
                >
                  <div className="h-4 w-24 rounded bg-surface-elevated" />
                  <div className="h-7 w-16 rounded bg-surface-elevated" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
              <article className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-muted">Available Tools</span>
                  <Wrench className="w-4 h-4 text-on-primary-container" aria-hidden="true" />
                </div>
                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {health?.availableTools ?? 0} / 3
                  </span>
                  <span className="font-label text-label-sm text-on-surface-subtle">Search · Calc · Python</span>
                </div>
              </article>

              <article className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-muted">Completed / Failed</span>
                  <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
                </div>
                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {health?.completedTasks ?? 0}
                    <span className="text-body-md text-error ml-2">/ {health?.failedTasks ?? 0} failed</span>
                  </span>
                  <span className="font-label text-label-sm text-on-surface-subtle">
                    {health?.databaseProvider || 'Database'}
                  </span>
                </div>
              </article>

              <article className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-muted">Total Executions</span>
                  <Activity className="w-4 h-4 text-primary-accent" aria-hidden="true" />
                </div>
                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {health?.totalExecutions ?? 0}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-subtle">Recorded traces</span>
                </div>
              </article>

              <article className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-muted">Backend Status</span>
                  <Radio className={`w-4 h-4 ${statusBadge.iconCls}`} aria-hidden="true" />
                </div>
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-title text-title-md text-on-surface">{statusBadge.label}</span>
                  <span className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm ${statusBadge.cls}`}>
                    {health?.modelName || 'Offline'}
                  </span>
                </div>
              </article>
            </div>
          )}

          {/* Honest Service Connectivity Matrix */}
          {health?.services && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
              {[
                { key: 'llm', label: 'Groq LLM', data: health.services.llm },
                { key: 'web_search', label: 'Tavily Web Search', data: health.services.web_search },
                { key: 'calculator', label: 'Calculator', data: health.services.calculator },
                { key: 'python_sandbox', label: 'Python Sandbox', data: health.services.python_sandbox },
                ...(health.services.database
                  ? [{ key: 'database', label: health.databaseProvider || 'Database', data: health.services.database }]
                  : []),
              ].map((svc) => (
                <div
                  key={svc.key}
                  className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-sm text-on-surface">{svc.label}</span>
                    <span
                      className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                        svc.data.connected
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {svc.data.connected ? 'Connected' : 'Unavailable'}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-on-surface-muted truncate" title={svc.data.message}>
                    {svc.data.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Autonomous Execution Pipeline */}
        <section
          aria-labelledby="workflow-heading"
          className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="workflow-heading" className="font-headline text-headline-md text-on-surface">
              Autonomous Execution Pipeline
            </h2>
            <p className="font-body text-body-sm text-on-surface-muted">
              Every prompt routes through a deterministic LangGraph state machine.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-gutter-md items-stretch">
            {[
              { num: '01', title: 'User Request', desc: 'Receives natural language task.', final: false },
              { num: '02', title: 'Agent Decision', desc: 'Evaluates if external tools are needed.', final: false },
              { num: '03', title: 'Tool Selection', desc: 'Chooses Search, Calc, or Python.', final: false },
              { num: '04', title: 'Tool Execution', desc: 'Runs operation with error recovery.', final: false },
              { num: '05', title: 'Final Response', desc: 'Synthesizes verified answer & logs.', final: true },
            ].map((step) => (
              <div
                key={step.num}
                className="bg-surface-elevated border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs"
              >
                <span
                  className={`font-mono text-mono-sm ${step.final ? 'text-success' : 'text-on-primary-container'}`}
                >
                  {step.num}
                </span>
                <span className="font-title text-title-md text-on-surface">{step.title}</span>
                <span className="font-body text-body-sm text-on-surface-muted">{step.desc}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Multi-Step Workflow Walkthrough */}
        <section
          aria-labelledby="multistep-heading"
          className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-subtle">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h2 id="multistep-heading" className="font-headline text-headline-md text-on-surface">
                  Multi-Step Workflow Walkthrough
                </h2>
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
                  Architecture Reference
                </span>
              </div>
              <p className="font-body text-body-sm text-on-surface-muted">
                Example Task: &#34;Find the latest USD to INR exchange rate and calculate the value of 250 USD.&#34;
              </p>
            </div>
            <div className="flex items-center gap-gutter-md">
              <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">6 Steps · 2 Tools</span>
              <button
                type="button"
                onClick={() => onLaunchPrompt('Find the latest USD to INR exchange rate and calculate the value of 250 USD.')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-surface-elevated border border-outline font-label text-label-sm text-on-surface hover:border-primary-accent cursor-pointer whitespace-nowrap"
              >
                <span>Try in Agent</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-on-surface-subtle">STEP 1</span>
              <span className="font-title text-title-md text-on-surface">Receive Request</span>
              <span className="font-body text-body-sm text-on-surface-muted">
                Parses target currency (INR) and amount (250 USD).
              </span>
            </div>
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-on-primary-container">STEP 2 · web_search</span>
              <span className="font-title text-title-md text-on-surface">Search Exchange Rate</span>
              <span className="font-body text-body-sm text-on-surface-muted">
                Queries Tavily Search API for current USD/INR rate.
              </span>
            </div>
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-on-surface-subtle">STEP 3</span>
              <span className="font-title text-title-md text-on-surface">Extract Retrieved Rate</span>
              <span className="font-body text-body-sm text-on-surface-muted">
                Passes live retrieved rate into next LangGraph turn.
              </span>
            </div>
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-secondary-accent">STEP 4 · calculator</span>
              <span className="font-title text-title-md text-on-surface">Dispatch to Calculator</span>
              <span className="font-body text-body-sm text-on-surface-muted">
                Evaluates 250 * retrieved_rate using AST parser.
              </span>
            </div>
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-on-surface-subtle">STEP 5</span>
              <span className="font-title text-title-md text-on-surface">Verify Calculation</span>
              <span className="font-body text-body-sm text-on-surface-muted">
                Captures exact result without LLM math guessing.
              </span>
            </div>
            <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-success">STEP 6</span>
              <span className="font-title text-title-md text-on-surface">Final Answer + Source</span>
              <span className="font-body text-body-sm text-on-surface-muted">
                Delivers conversion with cited URLs and execution logs.
              </span>
            </div>
          </div>
        </section>

        {/* Platform Capabilities */}
        <section aria-labelledby="features-heading" className="flex flex-col gap-gutter-lg">
          <h2 id="features-heading" className="font-headline text-headline-md text-on-surface">
            Platform Capabilities
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
            {[
              {
                title: 'Intelligent Tool Calling',
                desc: 'Automatically decides when to answer directly and when to invoke external LangChain tools.',
                icon: GitBranch,
              },
              {
                title: 'Real-Time Web Search',
                desc: 'Tavily-backed live web retrieval returning verified titles, URLs, and relevant snippets.',
                icon: Globe,
              },
              {
                title: 'Advanced Calculator',
                desc: 'Deterministic AST arithmetic and expression evaluation without LLM hallucination.',
                icon: Calculator,
              },
              {
                title: 'Python Execution',
                desc: 'Runs Python programs inside a network-disabled Docker sandbox with captured stdout and timeouts.',
                icon: Code2,
              },
              {
                title: 'Multi-Step Reasoning',
                desc: 'Chains multiple tools sequentially—feeding search outputs directly into calculation or code.',
                icon: Layers,
              },
              {
                title: 'Execution Transparency',
                desc: 'Inspect every tool selection, input payload, output result, duration, and error recovery step.',
                icon: Terminal,
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <article
                  key={feat.title}
                  className="bg-surface-card border border-outline-subtle rounded-lg p-gutter-xl flex flex-col gap-gutter-md h-full"
                >
                  <header className="flex items-center justify-between gap-gutter-md">
                    <h3 className="font-title text-title-md text-on-surface">{feat.title}</h3>
                    <div className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                  </header>
                  <p className="font-body text-body-md text-on-surface-muted">{feat.desc}</p>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
};
