/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AgentWorkspaceView } from './components/AgentWorkspaceView';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardView } from './components/DashboardView';
import { DocsView } from './components/DocsView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { ToolsView } from './components/ToolsView';
import type {
  AgentSettings,
  Conversation,
  ExecutionRecord,
  ExecutionStep,
  HealthStatus,
  NavPage,
} from './types';

const DEFAULT_SETTINGS: AgentSettings = {
  theme: 'dark',
  autoExpandActivity: true,
  toolsEnabled: {
    web_search: true,
    calculator: true,
    python_sandbox: true,
  },
  maxExecutionSteps: 10,
  toolTimeoutSeconds: 15,
  errorHandling: 'retry',
};

const SETTINGS_STORAGE_KEY = 'agentx_settings_v1';

const ROUTE_BY_PAGE: Record<NavPage, string> = {
  dashboard: '/',
  agent: '/agent',
  tools: '/tools',
  history: '/history',
  docs: '/docs',
  settings: '/settings',
};

function pageFromPathname(pathname: string): NavPage {
  if (pathname.startsWith('/agent')) return 'agent';
  if (pathname.startsWith('/tools')) return 'tools';
  if (pathname.startsWith('/history')) return 'history';
  if (pathname.startsWith('/docs')) return 'docs';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'dashboard';
}

function loadSettings(): AgentSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      toolsEnabled: {
        ...DEFAULT_SETTINGS.toolsEnabled,
        ...(parsed.toolsEnabled || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function AgentXShell() {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const activePage = pageFromPathname(location.pathname);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [executionsLoading, setExecutionsLoading] = useState(true);
  const [executionsError, setExecutionsError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AgentSettings>(loadSettings);

  const [isSending, setIsSending] = useState(false);
  const [liveEvents, setLiveEvents] = useState<ExecutionStep[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [activityOpen, setActivityOpen] = useState(true);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Delete',
    onConfirm: () => {},
  });

  const abortRef = useRef<AbortController | null>(null);
  const activityPanelRef = useRef<HTMLElement | null>(null);

  const navigate = useCallback(
    (page: NavPage) => {
      routerNavigate(ROUTE_BY_PAGE[page]);
    },
    [routerNavigate],
  );

  const fetchInitialData = useCallback(async () => {
    setHealthLoading(true);
    setExecutionsLoading(true);
    setHealthError(null);
    setExecutionsError(null);
    try {
      const [healthRes, convRes, execRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/conversations'),
        fetch('/api/executions'),
      ]);
      if (healthRes.ok) {
        setHealth(await healthRes.json());
      } else {
        setHealth(null);
        setHealthError(`Health check returned HTTP ${healthRes.status}.`);
      }
      if (convRes.ok) {
        const convList: Conversation[] = await convRes.json();
        setConversations(convList);
        setActiveConvId((prev) => {
          if (prev && convList.some((c) => c.id === prev)) return prev;
          return convList[0]?.id || '';
        });
      }
      if (execRes.ok) {
        setExecutions(await execRes.json());
      } else {
        setExecutionsError(`Execution history returned HTTP ${execRes.status}.`);
      }
    } catch {
      setHealth(null);
      setHealthError('Unable to reach the AgentX AI backend service.');
      setExecutionsError('Unable to load recent execution activity.');
    } finally {
      setHealthLoading(false);
      setExecutionsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const refreshTelemetry = useCallback(async () => {
    setHealthError(null);
    setExecutionsError(null);
    try {
      const [healthRes, execRes, convRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/executions'),
        fetch('/api/conversations'),
      ]);
      if (healthRes.ok) {
        setHealth(await healthRes.json());
      } else {
        setHealth(null);
        setHealthError(`Health check returned HTTP ${healthRes.status}.`);
      }
      if (execRes.ok) {
        setExecutions(await execRes.json());
      } else {
        setExecutionsError(`Execution history returned HTTP ${execRes.status}.`);
      }
      if (convRes.ok) {
        const convList: Conversation[] = await convRes.json();
        setConversations(convList);
      }
    } catch {
      setHealth(null);
      setHealthError('Unable to reach the AgentX AI backend service.');
      setExecutionsError('Unable to load recent execution activity.');
    } finally {
      setHealthLoading(false);
      setExecutionsLoading(false);
    }
  }, []);

  const createConversation = useCallback(async (title = 'New Agent Session'): Promise<Conversation> => {
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (res.ok) {
        const created: Conversation = await res.json();
        setConversations((prev) => [created, ...prev]);
        setActiveConvId(created.id);
        return created;
      }
    } catch {
      // Fallback local placeholder until first message persists it server-side
    }
    const localConv: Conversation = {
      id: `conv-${Date.now()}`,
      title,
      time: 'now',
      messages: [],
      activitySteps: [],
      activityDurationSec: 0,
    };
    setConversations((prev) => [localConv, ...prev]);
    setActiveConvId(localConv.id);
    return localConv;
  }, []);

  const handleNewChat = async () => {
    setChatError(null);
    setLiveEvents([]);
    await createConversation('New Agent Session');
    navigate('agent');
  };

  const handleSelectConversation = (convId: string) => {
    setChatError(null);
    setLiveEvents([]);
    setActiveConvId(convId);
    navigate('agent');
  };

  const handleRenameConversation = async (convId: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(convId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      });
      if (res.ok) {
        const updated: Conversation = await res.json();
        setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      }
    } catch {
      // ignore transient failure
    }
  };

  const handleRequestDeleteConversation = (conv: Conversation) => {
    setConfirmState({
      open: true,
      title: 'Delete Conversation',
      description: `Remove "${conv.title}" from conversation history? This cannot be undone.`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          await fetch(`/api/conversations/${encodeURIComponent(conv.id)}`, { method: 'DELETE' });
        } catch {
          // ignore
        }
        setConversations((prev) => {
          const remaining = prev.filter((c) => c.id !== conv.id);
          if (activeConvId === conv.id) {
            setActiveConvId(remaining[0]?.id || '');
          }
          return remaining;
        });
      },
    });
  };

  const handleDeleteExecution = (record: ExecutionRecord) => {
    setConfirmState({
      open: true,
      title: 'Delete Execution Record',
      description: `Remove execution trace "${record.task.slice(0, 60)}"? This cannot be undone.`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          const res = await fetch(`/api/executions/${encodeURIComponent(record.id)}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            setExecutions((prev) => prev.filter((item) => item.id !== record.id));
            await refreshTelemetry();
          }
        } catch {
          // ignore
        }
      },
    });
  };

  const handleRequestClearChat = () => {
    const conv = conversations.find((c) => c.id === activeConvId);
    if (!conv) return;
    setConfirmState({
      open: true,
      title: 'Clear Conversation',
      description: 'Clear all messages in the current thread? This cannot be undone.',
      confirmLabel: 'Clear',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        setChatError(null);
        setLiveEvents([]);
        try {
          const res = await fetch(`/api/conversations/${encodeURIComponent(conv.id)}/clear`, {
            method: 'POST',
          });
          if (res.ok) {
            const cleared: Conversation = await res.json();
            setConversations((prev) => prev.map((c) => (c.id === cleared.id ? cleared : c)));
            return;
          }
        } catch {
          // ignore
        }
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conv.id ? { ...c, messages: [], activitySteps: [], activityDurationSec: 0 } : c,
          ),
        );
      },
    });
  };

  const sendMessageToConversation = useCallback(
    async (targetConvId: string, message: string) => {
      setIsSending(true);
      setChatError(null);
      setLiveEvents([]);

      const controller = new AbortController();
      abortRef.current = controller;

      // Optimistically show the user message immediately in the chat view
      const optimisticUserMsg = {
        id: `pending-${Date.now()}`,
        role: 'user' as const,
        content: message,
        timestamp: new Date().toISOString().slice(11, 19),
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId ? { ...c, messages: [...c.messages, optimisticUserMsg] } : c,
        ),
      );

      try {
        const res = await fetch('/api/agent/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            conversation_id: targetConvId,
            message,
            settings,
          }),
          signal: controller.signal,
        });

        const contentType = res.headers.get('content-type') || '';
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || errJson.detail || `HTTP ${res.status}`);
        }

        if (contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let streamError: string | null = null;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const frames = buffer.split('\n\n');
            buffer = frames.pop() || '';

            for (const frame of frames) {
              if (!frame.trim()) continue;
              let eventName = 'message';
              const dataLines: string[] = [];
              for (const line of frame.split('\n')) {
                if (line.startsWith('event:')) {
                  eventName = line.slice('event:'.length).trim();
                } else if (line.startsWith('data:')) {
                  dataLines.push(line.slice('data:'.length).trim());
                }
              }
              if (dataLines.length === 0) continue;
              const rawPayload = dataLines.join('\n');
              let parsed: unknown;
              try {
                parsed = JSON.parse(rawPayload);
              } catch {
                parsed = rawPayload;
              }

              if (eventName === 'event' && parsed && typeof parsed === 'object') {
                const evt = parsed as ExecutionStep;
                setLiveEvents((prev) => {
                  const filtered = prev.filter(
                    (existing) => !(existing.status === 'Running' && existing.tool_name === evt.tool_name && evt.status !== 'Running'),
                  );
                  return [...filtered, evt];
                });
              } else if (eventName === 'done' && parsed && typeof parsed === 'object') {
                const payload = parsed as { conversation?: Conversation };
                if (payload.conversation) {
                  setConversations((prev) => {
                    const exists = prev.some((c) => c.id === payload.conversation!.id);
                    return exists
                      ? prev.map((c) => (c.id === payload.conversation!.id ? payload.conversation! : c))
                      : [payload.conversation!, ...prev];
                  });
                  setActiveConvId(payload.conversation.id);
                }
              } else if (eventName === 'error') {
                streamError = typeof parsed === 'string' ? parsed : 'Agent execution failed.';
              }
            }
          }

          if (streamError) {
            throw new Error(streamError);
          }
        } else {
          const data = await res.json();
          if (data.conversation) {
            setConversations((prev) => {
              const exists = prev.some((c) => c.id === data.conversation.id);
              return exists
                ? prev.map((c) => (c.id === data.conversation.id ? data.conversation : c))
                : [data.conversation, ...prev];
            });
            setActiveConvId(data.conversation.id);
          }
        }

        await refreshTelemetry();
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setChatError(
            err instanceof Error
              ? err.message
              : 'Could not complete agent request. Check backend configuration and API keys.',
          );
          await refreshTelemetry();
        }
      } finally {
        setIsSending(false);
        abortRef.current = null;
      }
    },
    [refreshTelemetry, settings],
  );

  const handleSendMessage = async (message: string) => {
    let targetConvId = activeConvId;
    if (!targetConvId || !conversations.some((c) => c.id === targetConvId)) {
      const created = await createConversation(message.slice(0, 42));
      targetConvId = created.id;
    }
    await sendMessageToConversation(targetConvId, message);
  };

  const handleLaunchPrompt = async (prompt: string) => {
    setChatError(null);
    setLiveEvents([]);
    const created = await createConversation(prompt.slice(0, 42));
    navigate('agent');
    await sendMessageToConversation(created.id, prompt);
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
    setIsSending(false);
  };

  const handleSaveSettings = (next: AgentSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const handleResetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
    } catch {
      // ignore
    }
  };

  const activeConversation =
    conversations.find((c) => c.id === activeConvId) ?? conversations[0] ?? null;

  const handleInspectExecution = useCallback(
    (executionId: string) => {
      routerNavigate(`/history?inspect=${encodeURIComponent(executionId)}`);
    },
    [routerNavigate],
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col lg:flex-row overflow-x-hidden">
      <Sidebar
        activePage={activePage}
        onNavigate={navigate}
        conversations={conversations}
        activeConvId={activeConvId}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleRequestDeleteConversation}
        onOpenMobileActivity={() => {
          setActivityOpen(true);
          if (activePage !== 'agent') navigate('agent');
          setTimeout(() => {
            activityPanelRef.current?.scrollIntoView({ behavior: 'smooth' });
          }, 50);
        }}
      />

      <Routes>
        <Route
          path="/"
          element={
            <DashboardView
              health={health}
              healthLoading={healthLoading}
              healthError={healthError}
              executions={executions}
              executionsLoading={executionsLoading}
              executionsError={executionsError}
              onRefresh={refreshTelemetry}
              onNavigate={navigate}
              onLaunchPrompt={handleLaunchPrompt}
              onInspectExecution={handleInspectExecution}
            />
          }
        />
        <Route
          path="/agent"
          element={
            <AgentWorkspaceView
              conversation={activeConversation}
              settings={settings}
              isSending={isSending}
              liveEvents={liveEvents}
              errorMessage={chatError}
              activityOpen={activityOpen}
              onToggleActivity={() => setActivityOpen((o) => !o)}
              onSendMessage={handleSendMessage}
              onStopGeneration={handleStopGeneration}
              onNewChat={handleNewChat}
              onRequestClearChat={handleRequestClearChat}
              activityPanelRef={activityPanelRef}
            />
          }
        />
        <Route path="/tools" element={<ToolsView toolTimeoutSeconds={settings.toolTimeoutSeconds} />} />
        <Route
          path="/history"
          element={
            <HistoryView
              records={executions}
              onOpenConversation={handleSelectConversation}
              onDeleteExecution={handleDeleteExecution}
              onNavigate={navigate}
            />
          }
        />
        <Route path="/docs" element={<DocsView />} />
        <Route
          path="/settings"
          element={
            <SettingsView
              settings={settings}
              health={health}
              onSaveSettings={handleSaveSettings}
              onResetDefaults={handleResetSettings}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={confirmState.onConfirm}
      />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AgentXShell />
    </BrowserRouter>
  );
}
