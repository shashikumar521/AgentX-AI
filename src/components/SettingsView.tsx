import React, { useEffect, useState } from 'react';
import type { AgentSettings, HealthStatus } from '../types';
import { ConfirmModal } from './ConfirmModal';

interface SettingsViewProps {
  settings: AgentSettings;
  health: HealthStatus | null;
  onSaveSettings: (next: AgentSettings) => void;
  onResetDefaults: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  health,
  onSaveSettings,
  onResetDefaults,
}) => {
  const [draft, setDraft] = useState<AgentSettings>(settings);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const showBanner = (msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => setBannerMessage(null), 2500);
  };

  const handleSave = () => {
    onSaveSettings(draft);
    showBanner('Workspace preferences updated.');
  };

  const handleConfirmReset = () => {
    setResetModalOpen(false);
    onResetDefaults();
    showBanner('Preferences restored to defaults.');
  };

  return (
    <main className="flex-1 min-w-0 px-gutter-lg py-gutter-xl lg:px-section lg:py-section">
      <div className="max-w-4xl mx-auto flex flex-col gap-gutter-xl">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">Settings</h1>
            <p className="font-body text-body-md text-on-surface-muted">
              Configure workspace preferences, model parameters, tool toggles, and execution limits.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            className="px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent cursor-pointer whitespace-nowrap"
          >
            Save Preferences
          </button>
        </header>

        {bannerMessage && (
          <div
            role="status"
            className="bg-success-container/40 border border-success rounded-lg px-gutter-lg py-gutter-md font-body text-body-sm text-on-success-container"
          >
            {bannerMessage}
          </div>
        )}

        {/* GENERAL */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <h2 className="font-headline text-headline-md text-on-surface">General</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface">Theme Preference</span>
              <select
                value={draft.theme}
                onChange={() => setDraft({ ...draft, theme: 'dark' })}
                className="rounded bg-surface-elevated border border-outline px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface"
              >
                <option value="dark">Dark SaaS (#080B14)</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-gutter-md bg-surface-elevated border border-outline-subtle rounded-lg px-gutter-md py-gutter-sm cursor-pointer">
              <span className="font-body text-body-sm text-on-surface">Auto-expand Activity Panel</span>
              <input
                type="checkbox"
                checked={draft.autoExpandActivity}
                onChange={(e) => setDraft({ ...draft, autoExpandActivity: e.target.checked })}
                className="rounded bg-surface border-outline text-primary focus:ring-primary-accent"
              />
            </label>
          </div>
        </section>

        {/* MODEL & BACKEND STATUS (No API key or DB credential inputs!) */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">Backend &amp; Model Configuration</h2>
            <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
              Secrets Managed via Server ENV
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <div className="bg-surface-elevated border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-subtle">Backend Status</span>
              <span
                className={`font-title text-title-md ${
                  health?.status === 'online'
                    ? 'text-success'
                    : health?.status === 'degraded'
                    ? 'text-warning'
                    : 'text-error'
                }`}
              >
                {health ? health.status.toUpperCase() : 'OFFLINE'}
              </span>
            </div>
            <div className="bg-surface-elevated border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-subtle">Database Storage</span>
              <span className="font-title text-title-md text-on-surface">
                {health?.databaseProvider || 'Database'}
              </span>
              <span className={`font-label text-label-sm ${health?.databaseConnected ? 'text-success' : 'text-error'}`}>
                {health?.databaseConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <div className="bg-surface-elevated border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-subtle">LLM Provider &amp; Model</span>
              <span className="font-title text-title-md text-on-surface">
                {health?.modelProvider || 'Groq API'}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-muted truncate">
                {health?.modelName || 'llama-3.3-70b-versatile'}
              </span>
            </div>
            <div className="bg-surface-elevated border border-outline-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-subtle">LLM Key Status</span>
              <span
                className={`font-label text-label-sm ${
                  health?.modelConfigured ? 'text-success' : 'text-warning'
                }`}
              >
                {health?.modelConfigured ? 'Configured' : 'Awaiting GROQ_API_KEY in backend .env'}
              </span>
            </div>
          </div>
        </section>

        {/* TOOL CONFIGURATION */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-on-surface">Tool Configuration</h2>
          <div className="flex flex-col gap-gutter-sm">
            <label className="flex items-center justify-between bg-surface-elevated border border-outline-subtle rounded-lg px-gutter-md py-gutter-md cursor-pointer">
              <div>
                <span className="font-title text-title-md text-on-surface block">Web Search</span>
                <span className="font-body text-body-sm text-on-surface-muted">Tavily real-time web retrieval</span>
              </div>
              <input
                type="checkbox"
                checked={draft.toolsEnabled.web_search}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    toolsEnabled: { ...draft.toolsEnabled, web_search: e.target.checked },
                  })
                }
                className="rounded bg-surface border-outline text-primary focus:ring-primary-accent"
              />
            </label>
            <label className="flex items-center justify-between bg-surface-elevated border border-outline-subtle rounded-lg px-gutter-md py-gutter-md cursor-pointer">
              <div>
                <span className="font-title text-title-md text-on-surface block">Calculator</span>
                <span className="font-body text-body-sm text-on-surface-muted">
                  Deterministic AST arithmetic evaluation
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.toolsEnabled.calculator}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    toolsEnabled: { ...draft.toolsEnabled, calculator: e.target.checked },
                  })
                }
                className="rounded bg-surface border-outline text-primary focus:ring-primary-accent"
              />
            </label>
            <label className="flex items-center justify-between bg-surface-elevated border border-outline-subtle rounded-lg px-gutter-md py-gutter-md cursor-pointer">
              <div>
                <span className="font-title text-title-md text-on-surface block">
                  Python Execution (Isolated Sandbox)
                </span>
                <span className="font-body text-body-sm text-on-surface-muted">
                  Restricted Docker container execution
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.toolsEnabled.python_sandbox}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    toolsEnabled: { ...draft.toolsEnabled, python_sandbox: e.target.checked },
                  })
                }
                className="rounded bg-surface border-outline text-primary focus:ring-primary-accent"
              />
            </label>
          </div>
        </section>

        {/* AGENT CONFIGURATION */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <h2 className="font-headline text-headline-md text-on-surface">Agent Configuration</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface">Max Execution Steps</span>
              <input
                type="number"
                min={1}
                max={25}
                value={draft.maxExecutionSteps}
                onChange={(e) =>
                  setDraft({ ...draft, maxExecutionSteps: Number(e.target.value) || 10 })
                }
                className="rounded bg-surface-elevated border border-outline px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface">Tool Timeout (seconds)</span>
              <input
                type="number"
                min={5}
                max={60}
                value={draft.toolTimeoutSeconds}
                onChange={(e) =>
                  setDraft({ ...draft, toolTimeoutSeconds: Number(e.target.value) || 15 })
                }
                className="rounded bg-surface-elevated border border-outline px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface">Error Handling</span>
              <select
                value={draft.errorHandling}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    errorHandling: e.target.value === 'fail' ? 'fail' : 'retry',
                  })
                }
                className="rounded bg-surface-elevated border border-outline px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface"
              >
                <option value="retry">Auto-retry once, then surface error</option>
                <option value="fail">Fail fast with recovery prompt</option>
              </select>
            </label>
          </div>
        </section>

        {/* ABOUT & DESTRUCTIVE RESET */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-surface">AgentX AI · v1.0.0</h2>
            <span className="font-body text-body-sm text-on-surface-muted">
              Powered by FastAPI, LangGraph, Groq, React, TypeScript &amp; Tailwind CSS.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="px-gutter-lg py-gutter-sm rounded bg-error text-on-error font-label text-label-lg hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            Reset Defaults
          </button>
        </section>
      </div>

      <ConfirmModal
        open={resetModalOpen}
        title="Reset All Preferences?"
        description="This restores default tool toggles and execution limits."
        confirmLabel="Reset Defaults"
        onCancel={() => setResetModalOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </main>
  );
};
