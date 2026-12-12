import React, { useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Code2,
  Cpu,
  Database,
  GitBranch,
  Globe,
  History,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Terminal,
  WifiOff,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { ExecutionRecord, HealthStatus, NavPage } from '../types';

interface DashboardViewProps {
  health: HealthStatus | null;
  healthLoading: boolean;
  healthError: string | null;
  executions: ExecutionRecord[];
  executionsLoading: boolean;
  executionsError: string | null;
  onRefresh: () => void | Promise<void>;
  onNavigate: (page: NavPage) => void;
  onLaunchPrompt: (prompt: string) => void;
  onInspectExecution: (executionId: string) => void;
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
  healthError,
  executions,
  executionsLoading,
  executionsError,
  onRefresh,
  onNavigate,
  onLaunchPrompt,
  onInspectExecution,
}) => {
  const [scenario, setScenario] = useState<'india' | 'fx'>('india');
  const [imgFailed, setImgFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const activeScenario = PREVIEW_SCENARIOS[scenario];
  const recentExecutions = executions.slice(0, 5);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const overallHealthState = (() => {
    if (healthLoading) {
      return {
        label: 'Checking services',
        textCls: 'text-on-surface-muted',
        borderCls: 'border-outline-subtle',
      };
    }
    if (healthError || !health) {
      return {
        label: 'Backend Disconnected',
        textCls: 'text-error',
        borderCls: 'border-error/40',
      };
    }
    if (health.status === 'online') {
      return {
        label: 'All Systems Operational',
        textCls: 'text-success',
        borderCls: 'border-success/30',
      };
    }
    if (health.status === 'degraded') {
      return {
        label: 'Partial Connectivity',
        textCls: 'text-warning',
        borderCls: 'border-warning/40',
      };
    }
    return {
      label: 'Services Offline',
      textCls: 'text-error',
      borderCls: 'border-error/40',
    };
  })();

  const totalExecs = health?.totalExecutions ?? executions.length;
  const completedExecs =
    health?.completedTasks ?? executions.filter((item) => item.status === 'Successful').length;
  const failedExecs =
    health?.failedTasks ?? executions.filter((item) => item.status === 'Failed').length;
  const availableTools = health?.availableTools ?? 0;
  const passRate = totalExecs > 0 ? Math.round((completedExecs / totalExecs) * 100) : null;

  const backendServices = [
    {
      id: 'llm',
      name: 'Groq API',
      icon: Cpu,
      data: health?.services?.llm,
      detail: health?.modelName ? `Model · ${health.modelName}` : 'LLM inference provider',
    },
    {
      id: 'web_search',
      name: 'Tavily Web Search',
      icon: Globe,
      data: health?.services?.web_search,
      detail: health?.services?.web_search?.provider || 'Live search API',
    },
    {
      id: 'database',
      name: 'Database',
      icon: Database,
      data:
        health?.services?.database ??
        (health
          ? {
              connected: Boolean(health.databaseConnected),
              provider: health.databaseProvider || 'Database',
              message: health.databaseConnected
                ? `${health.databaseProvider || 'Database'} storage connected.`
                : 'Database connection unavailable.',
            }
          : undefined),
      detail: health?.databaseProvider || 'Persistent trace storage',
    },
    {
      id: 'python_sandbox',
      name: 'Python Executor',
      icon: Code2,
      data: health?.services?.python_sandbox,
      detail: health?.services?.python_sandbox?.provider || 'Restricted execution runtime',
    },
  ];

  const renderExecutionStatus = (status: ExecutionRecord['status']) => {
    if (status === 'Successful') {
      return (
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-success whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Successful</span>
        </span>
      );
    }
    if (status === 'Failed') {
      return (
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-error whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Failed</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-running whitespace-nowrap">
        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
        <span>Running</span>
      </span>
    );
  };

  return (
    <main className="flex-1 min-w-0 px-gutter-lg py-gutter-lg lg:px-gutter-xl lg:py-gutter-xl">
      <div className="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
        {/* 1. Hero Section */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-lg lg:p-gutter-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center gap-gutter-sm font-label text-label-sm text-on-surface-muted">
                  <span className="text-primary-accent">LangGraph + LangChain Autonomous Engine</span>
                  <span aria-hidden="true">·</span>
                  <span className={overallHealthState.textCls}>{overallHealthState.label}</span>
                </div>

                <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
                  Your AI Agent. Beyond Conversations.
                </h1>

                <p className="font-body text-body-md text-on-surface-muted max-w-prose leading-relaxed text-pretty">
                  An intelligent agent that thinks, searches the web, evaluates math, and runs Python in a
                  restricted runtime with transparent step-by-step execution logs.
                </p>
              </div>

              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center gap-gutter-md">
                  <button
                    type="button"
                    onClick={() => onNavigate('agent')}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-2.5 rounded-lg bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-accent transition-colors duration-state-change cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>Start Building</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('tools')}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-2.5 rounded-lg bg-surface-elevated text-on-surface border border-outline font-label text-label-lg hover:border-primary-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-accent transition-colors duration-state-change cursor-pointer whitespace-nowrap"
                  >
                    <Wrench className="w-4 h-4" aria-hidden="true" />
                    <span>Explore Tools</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-gutter-sm gap-y-1 font-mono text-mono-sm text-on-surface-subtle pt-gutter-xs border-t border-outline-subtle">
                  <span>Tavily Search</span>
                  <span aria-hidden="true">·</span>
                  <span>AST Calculator</span>
                  <span aria-hidden="true">·</span>
                  <span>Python Sandbox</span>
                  <span aria-hidden="true">·</span>
                  <span>{health?.modelName || 'Groq LLM'}</span>
                </div>
              </div>
            </div>

            {/* Hero Visual + Multi-Step Task Launcher */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-gutter-md">
              <div className="rounded-lg overflow-hidden border border-outline-subtle bg-surface">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/agentx_hero_node_1797097387458.jpg"
                    alt="AgentX AI autonomous node orchestration network"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-36 sm:h-40 object-cover"
                  />
                ) : (
                  <div className="w-full h-36 sm:h-40 bg-gradient-to-br from-primary-container via-surface-elevated to-surface flex flex-col items-center justify-center gap-gutter-xs p-gutter-md">
                    <Cpu className="w-8 h-8 text-primary-accent" aria-hidden="true" />
                    <span className="font-mono text-mono-sm text-on-surface-muted">
                      Autonomous Node Orchestration
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Multi-Step Task Launcher
                  </span>
                  <div className="flex items-center gap-1 p-0.5 rounded-md bg-surface-elevated border border-outline-subtle">
                    <button
                      type="button"
                      onClick={() => setScenario('india')}
                      className={`px-gutter-sm py-1 rounded font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
                        scenario === 'india'
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-muted hover:text-on-surface'
                      }`}
                    >
                      India 5%
                    </button>
                    <button
                      type="button"
                      onClick={() => setScenario('fx')}
                      className={`px-gutter-sm py-1 rounded font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
                        scenario === 'fx'
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-muted hover:text-on-surface'
                      }`}
                    >
                      USD→INR
                    </button>
                  </div>
                </div>

                <div className="bg-surface-elevated rounded-md px-gutter-md py-gutter-sm border border-outline-subtle flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-body-sm text-on-surface min-w-0 truncate" title={activeScenario.rawPrompt}>
                    {activeScenario.prompt}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLaunchPrompt(activeScenario.rawPrompt)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-gutter-md py-1 rounded-md bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-sm hover:bg-primary hover:text-on-primary transition-colors duration-state-change cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Run</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded bg-surface-card border border-outline-subtle min-w-0">
                    <span className="flex items-center gap-1.5 text-on-surface min-w-0">
                      <Globe className="w-3.5 h-3.5 text-primary-accent shrink-0" aria-hidden="true" />
                      <span className="font-mono text-mono-sm truncate">{activeScenario.s1}</span>
                    </span>
                    <span className="font-label text-label-sm text-on-surface-subtle shrink-0">1</span>
                  </div>
                  <div className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded bg-surface-card border border-outline-subtle min-w-0">
                    <span className="flex items-center gap-1.5 text-on-surface min-w-0">
                      <Calculator className="w-3.5 h-3.5 text-secondary-accent shrink-0" aria-hidden="true" />
                      <span className="font-mono text-mono-sm truncate">{activeScenario.s2}</span>
                    </span>
                    <span className="font-label text-label-sm text-on-surface-subtle shrink-0">2</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. System Overview (4 Real Metric Cards) */}
        <section aria-labelledby="stats-heading" className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5">
              <h2 id="stats-heading" className="font-headline text-headline-md text-on-surface">
                System Overview
              </h2>
              <p className="font-body text-body-sm text-on-surface-subtle">
                Live operational metrics synchronized from backend telemetry.
              </p>
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={healthLoading || refreshing}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-lg bg-surface-card border border-outline-subtle text-on-surface-muted hover:text-on-surface hover:border-outline font-label text-label-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${healthLoading || refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>

          {healthError && (
            <div
              role="alert"
              className="rounded-lg bg-error-container/40 border border-error/40 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
            >
              <span className="inline-flex items-center gap-gutter-sm font-body text-body-sm text-on-error-container">
                <AlertCircle className="w-4 h-4 text-error shrink-0" aria-hidden="true" />
                <span>{healthError}</span>
              </span>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="px-gutter-md py-1 rounded bg-surface-card border border-error/40 font-label text-label-sm text-on-surface hover:border-error cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {healthLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-lg flex flex-col gap-gutter-md animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-28 rounded bg-surface-elevated" />
                    <div className="h-8 w-8 rounded-lg bg-surface-elevated" />
                  </div>
                  <div className="h-8 w-20 rounded bg-surface-elevated" />
                  <div className="h-3 w-32 rounded bg-surface-elevated" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg items-stretch">
              {/* Card 1: Available Tools */}
              <article className="bg-surface-card border border-outline-subtle hover:border-outline rounded-xl p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors duration-state-change">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">Available Tools</span>
                  <div className="w-8 h-8 rounded-lg bg-primary-container/80 text-primary-accent flex items-center justify-center shrink-0">
                    <Wrench className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {availableTools}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-subtle tabular-nums">/ 3 enabled</span>
                </div>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-subtle">
                  <span className="font-body text-label-sm text-on-surface-subtle truncate">
                    Search · Calc · Python
                  </span>
                  <span
                    className={`font-label text-label-sm shrink-0 ${
                      availableTools === 3
                        ? 'text-success'
                        : availableTools > 0
                        ? 'text-warning'
                        : 'text-error'
                    }`}
                  >
                    {availableTools === 3 ? 'Ready' : availableTools > 0 ? 'Partial' : 'Unavailable'}
                  </span>
                </div>
              </article>

              {/* Card 2: Successful Executions */}
              <article className="bg-surface-card border border-outline-subtle hover:border-outline rounded-xl p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors duration-state-change">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">Successful Executions</span>
                  <div className="w-8 h-8 rounded-lg bg-success-container/70 text-success flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {completedExecs}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-subtle tabular-nums">
                    {passRate !== null ? `${passRate}% rate` : 'No runs'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-subtle">
                  <span className="font-body text-label-sm text-on-surface-subtle">Verified completions</span>
                  <span className="font-label text-label-sm text-success shrink-0">
                    {completedExecs > 0 ? 'Nominal' : 'Idle'}
                  </span>
                </div>
              </article>

              {/* Card 3: Failed Executions */}
              <article className="bg-surface-card border border-outline-subtle hover:border-outline rounded-xl p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors duration-state-change">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">Failed Executions</span>
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      failedExecs > 0
                        ? 'bg-error-container/80 text-error'
                        : 'bg-surface-elevated text-on-surface-muted'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {failedExecs}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-subtle">recorded errors</span>
                </div>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-subtle">
                  <span className="font-body text-label-sm text-on-surface-subtle">Tool &amp; runtime faults</span>
                  <span
                    className={`font-label text-label-sm shrink-0 ${
                      failedExecs > 0 ? 'text-error' : 'text-on-surface-muted'
                    }`}
                  >
                    {failedExecs > 0 ? 'Needs Review' : 'Clear'}
                  </span>
                </div>
              </article>

              {/* Card 4: Total Executions */}
              <article className="bg-surface-card border border-outline-subtle hover:border-outline rounded-xl p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors duration-state-change">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">Total Executions</span>
                  <div className="w-8 h-8 rounded-lg bg-primary-container/80 text-secondary-accent flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {totalExecs}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-subtle">total runs</span>
                </div>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-subtle">
                  <span className="font-body text-label-sm text-on-surface-subtle truncate">
                    {health?.databaseProvider || 'Execution log'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('history')}
                    className="font-label text-label-sm text-primary-accent hover:underline cursor-pointer shrink-0"
                  >
                    Audit
                  </button>
                </div>
              </article>
            </div>
          )}
        </section>

        {/* 3. Backend Health Monitoring */}
        <section aria-labelledby="health-heading" className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5">
              <h2 id="health-heading" className="font-headline text-headline-md text-on-surface">
                Backend Health Monitoring
              </h2>
              <p className="font-body text-body-sm text-on-surface-subtle">
                Live connectivity diagnostics for Groq API, Tavily Web Search, Database, and Python Executor.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-gutter-md py-1 rounded-md bg-surface-card border font-label text-label-sm ${overallHealthState.borderCls} ${overallHealthState.textCls}`}
            >
              {healthLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : healthError || !health ? (
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : health.status === 'online' ? (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{overallHealthState.label}</span>
            </span>
          </div>

          {healthLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-lg flex flex-col gap-gutter-sm animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-28 rounded bg-surface-elevated" />
                    <div className="h-4 w-20 rounded bg-surface-elevated" />
                  </div>
                  <div className="h-3 w-36 rounded bg-surface-elevated" />
                  <div className="h-3 w-full rounded bg-surface-elevated" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
              {backendServices.map((svc) => {
                const Icon = svc.icon;
                const isError = Boolean(healthError || !health || !svc.data);
                const isConnected = !isError && Boolean(svc.data?.connected);

                const stateBadge = isError
                  ? { label: 'Error', cls: 'text-error', Icon: AlertCircle }
                  : isConnected
                  ? { label: 'Connected', cls: 'text-success', Icon: CheckCircle2 }
                  : { label: 'Disconnected', cls: 'text-warning', Icon: WifiOff };

                const StateIcon = stateBadge.Icon;
                const message = isError
                  ? healthError || 'Could not retrieve service telemetry.'
                  : svc.data?.message || 'Service status reported.';

                return (
                  <article
                    key={svc.id}
                    className="bg-surface-card border border-outline-subtle hover:border-outline rounded-xl p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-surface-elevated border border-outline-subtle flex items-center justify-center text-on-surface-muted shrink-0">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="font-title text-title-md text-on-surface truncate">{svc.name}</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-label text-label-sm shrink-0 ${stateBadge.cls}`}
                      >
                        <StateIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{stateBadge.label}</span>
                      </span>
                    </div>

                    <div className="flex flex-col gap-1 pt-1">
                      <span className="font-mono text-mono-sm text-on-surface-subtle truncate" title={svc.detail}>
                        {svc.detail}
                      </span>
                      <p className="font-body text-body-sm text-on-surface-muted line-clamp-2" title={message}>
                        {message}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Recent Agent Activity */}
        <section
          aria-labelledby="recent-activity-heading"
          className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-subtle">
            <div className="flex flex-col gap-0.5">
              <h2 id="recent-activity-heading" className="font-headline text-headline-md text-on-surface">
                Recent Agent Activity
              </h2>
              <p className="font-body text-body-sm text-on-surface-subtle">
                Latest autonomous agent executions from persistent execution history.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-lg bg-surface-elevated border border-outline text-on-surface hover:border-primary-accent font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>View All History</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {executionsLoading ? (
            <div className="flex flex-col gap-gutter-sm">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-surface border border-outline-subtle p-gutter-md flex items-center justify-between gap-gutter-md animate-pulse"
                >
                  <div className="flex flex-col gap-2 flex-1">
                    <div className="h-4 w-2/3 rounded bg-surface-elevated" />
                    <div className="h-3 w-1/3 rounded bg-surface-elevated" />
                  </div>
                  <div className="h-7 w-24 rounded bg-surface-elevated" />
                </div>
              ))}
            </div>
          ) : executionsError ? (
            <div
              role="alert"
              className="rounded-lg bg-error-container/30 border border-error/40 p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md"
            >
              <div className="flex items-center gap-gutter-sm text-on-error-container">
                <AlertCircle className="w-4 h-4 text-error shrink-0" aria-hidden="true" />
                <span className="font-body text-body-sm">{executionsError}</span>
              </div>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="px-gutter-md py-1.5 rounded-md bg-surface-card border border-error/40 font-label text-label-sm text-on-surface hover:border-error cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : recentExecutions.length === 0 ? (
            <div className="rounded-lg bg-surface border border-outline-subtle p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
              <div className="w-10 h-10 rounded-lg bg-surface-elevated border border-outline-subtle flex items-center justify-center text-on-surface-muted">
                <History className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-title text-title-md text-on-surface">No recent executions yet</h3>
              <p className="font-body text-body-sm text-on-surface-muted max-w-md">
                Run a multi-step prompt from the launcher above or open the AI Agent workspace to record your first execution trace.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('agent')}
                className="mt-1 inline-flex items-center gap-1.5 px-gutter-lg py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:bg-primary-accent transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Start Agent Session</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-outline-subtle rounded-lg border border-outline-subtle bg-surface overflow-hidden">
              {recentExecutions.map((record) => {
                const toolsLabel = record.tools && record.tools !== 'None' ? record.tools : 'Direct LLM';
                return (
                  <div
                    key={record.id}
                    className="p-gutter-md hover:bg-surface-elevated/60 transition-colors duration-state-change flex flex-col md:flex-row md:items-center justify-between gap-gutter-sm md:gap-gutter-lg"
                  >
                    <div className="flex flex-col gap-1 min-w-0 flex-1">
                      <p className="font-body text-body-md text-on-surface truncate" title={record.task}>
                        {record.task}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-gutter-sm gap-y-1 font-mono text-mono-sm text-on-surface-subtle">
                        <span className="text-on-surface-muted">{toolsLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{record.calls} {record.calls === 1 ? 'call' : 'calls'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{record.datetime}</span>
                        {record.duration && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{record.duration}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-gutter-md shrink-0">
                      {renderExecutionStatus(record.status)}
                      <button
                        type="button"
                        onClick={() => onInspectExecution(record.id)}
                        className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-md bg-surface-card border border-outline-subtle text-on-surface hover:border-primary-accent font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Details</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Autonomous Execution Pipeline */}
        <section
          aria-labelledby="workflow-heading"
          className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col gap-0.5">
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
                  className={`font-mono text-mono-sm tabular-nums ${
                    step.final ? 'text-success' : 'text-on-primary-container'
                  }`}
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
          className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-subtle">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h2 id="multistep-heading" className="font-headline text-headline-md text-on-surface">
                  Multi-Step Workflow Walkthrough
                </h2>
                <span className="font-mono text-mono-sm text-primary-accent">Architecture Reference</span>
              </div>
              <p className="font-body text-body-sm text-on-surface-muted">
                Example Task: &#34;Find the latest USD to INR exchange rate and calculate the value of 250 USD.&#34;
              </p>
            </div>
            <div className="flex items-center gap-gutter-md">
              <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">6 Steps · 2 Tools</span>
              <button
                type="button"
                onClick={() =>
                  onLaunchPrompt('Find the latest USD to INR exchange rate and calculate the value of 250 USD.')
                }
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg bg-surface-elevated border border-outline font-label text-label-sm text-on-surface hover:border-primary-accent transition-colors cursor-pointer whitespace-nowrap"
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
        <section aria-labelledby="features-heading" className="flex flex-col gap-gutter-md">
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
                desc: 'Runs Python programs inside a restricted runtime with captured stdout, AST checks, and timeouts.',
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
                  className="bg-surface-card border border-outline-subtle hover:border-outline rounded-xl p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md h-full transition-colors duration-state-change"
                >
                  <header className="flex items-center justify-between gap-gutter-md">
                    <h3 className="font-title text-title-md text-on-surface">{feat.title}</h3>
                    <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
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
