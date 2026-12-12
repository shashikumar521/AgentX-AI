import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Check,
  Cpu,
  History,
  LayoutDashboard,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { Conversation, NavPage } from '../types';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  conversations: Conversation[];
  activeConvId: string;
  onSelectConversation: (convId: string) => void;
  onNewChat: () => void;
  onRenameConversation: (convId: string, newTitle: string) => Promise<void>;
  onDeleteConversation: (conv: Conversation) => void;
  onOpenMobileActivity?: () => void;
}

const SIDEBAR_COLLAPSED_KEY = 'agentx_sidebar_collapsed_v1';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agent', label: 'AI Agent', icon: Bot },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'history', label: 'Execution History', icon: History },
  { id: 'docs', label: 'Documentation', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  conversations,
  activeConvId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onOpenMobileActivity,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
    } catch {
      // ignore storage quota
    }
  }, [collapsed]);

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleNavClick = (page: NavPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const commitRename = async (convId: string) => {
    const trimmed = editingTitle.trim();
    setEditingId(null);
    if (trimmed) {
      await onRenameConversation(convId, trimmed);
    }
  };

  // On mobile drawer we always display the full sidebar layout cleanly
  const isCompact = collapsed && !mobileOpen;

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between px-gutter-lg py-gutter-md bg-surface-sidebar border-b border-outline-subtle sticky top-0 z-30">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated text-on-surface border border-outline-subtle hover:border-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-accent shrink-0 cursor-pointer"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-gutter-sm min-w-0 cursor-pointer"
          >
            <div className="w-7 h-7 rounded bg-primary flex items-center justify-center text-on-primary shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="font-headline text-title-md text-on-surface whitespace-nowrap truncate">
              AgentX AI
            </span>
          </button>
        </div>
        {activePage === 'agent' && onOpenMobileActivity ? (
          <button
            type="button"
            onClick={onOpenMobileActivity}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-surface-elevated border border-outline text-on-surface font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-primary-accent" aria-hidden="true" />
            <span>Activity</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onNewChat();
              setMobileOpen(false);
            }}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Chat</span>
          </button>
        )}
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-surface/80 backdrop-blur-xs z-30 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Persistent Left Sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={`fixed inset-y-0 left-0 z-40 bg-surface-sidebar border-r border-outline-subtle flex flex-col justify-between transform lg:translate-x-0 lg:static lg:min-h-screen shrink-0 transition-transform duration-surface-enter ease-surface-enter ${
          mobileOpen ? 'translate-x-0 w-64' : `-translate-x-full ${isCompact ? 'lg:w-[76px]' : 'lg:w-64'}`
        }`}
      >
        <div className={`flex flex-col gap-gutter-lg ${isCompact ? 'p-gutter-md items-center' : 'p-gutter-lg'}`}>
          {/* Brand + Collapse Toggle */}
          <div
            className={`flex items-center w-full ${
              isCompact ? 'flex-col gap-gutter-sm' : 'justify-between gap-gutter-sm'
            }`}
          >
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              title="AgentX AI — Dashboard"
              className={`flex items-center gap-gutter-md text-left cursor-pointer min-w-0 ${
                isCompact ? 'justify-center' : ''
              }`}
            >
              <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-on-primary shrink-0 shadow-sm">
                <Cpu className="w-5 h-5" aria-hidden="true" />
              </div>
              {!isCompact && (
                <div className="flex flex-col min-w-0">
                  <span className="font-headline text-title-md text-on-surface whitespace-nowrap">AgentX AI</span>
                  <span className="font-body text-label-sm text-on-surface-subtle truncate">
                    Think Beyond. Execute Smarter.
                  </span>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isCompact}
              title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated border border-transparent hover:border-outline-subtle transition-colors duration-state-change shrink-0 cursor-pointer"
            >
              {isCompact ? (
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* New Chat CTA */}
          <button
            type="button"
            onClick={() => {
              onNewChat();
              setMobileOpen(false);
            }}
            aria-label="New Chat"
            title={isCompact ? 'New Chat' : undefined}
            className={`inline-flex items-center justify-center gap-gutter-sm rounded-lg bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-accent transition-colors duration-state-change ease-state-change whitespace-nowrap cursor-pointer ${
              isCompact ? 'w-11 h-10 p-0' : 'w-full px-gutter-lg py-gutter-sm'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!isCompact && <span>New Chat</span>}
          </button>

          {/* Main Navigation */}
          <div className="flex flex-col gap-gutter-xs w-full">
            {!isCompact && (
              <span className="px-gutter-sm font-label text-label-sm text-on-surface-subtle">
                Workspace
              </span>
            )}
            <nav aria-label="Main navigation" className="flex flex-col gap-1 w-full">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={isCompact ? item.label : undefined}
                    title={isCompact ? item.label : undefined}
                    className={`flex items-center rounded-lg font-label text-label-lg border transition-colors duration-state-change whitespace-nowrap cursor-pointer ${
                      isCompact
                        ? 'justify-center w-11 h-10 mx-auto p-0'
                        : 'gap-gutter-md px-gutter-md py-2 text-left w-full'
                    } ${
                      isActive
                        ? 'bg-primary-container text-on-primary-container border-primary/40 shadow-xs'
                        : 'border-transparent text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? 'text-primary-accent' : ''}`}
                      aria-hidden="true"
                    />
                    {!isCompact && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Recent Conversations */}
          {isCompact ? (
            <div className="w-full pt-gutter-md border-t border-outline-subtle flex flex-col items-center">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar to view recent conversations"
                title={`Recent Conversations (${conversations.length})`}
                className="w-11 h-10 rounded-lg flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated transition-colors cursor-pointer relative"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-outline-subtle w-full">
              <div className="flex items-center justify-between px-gutter-xs">
                <span className="font-label text-label-sm text-on-surface-subtle">Recent Conversations</span>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {filteredConversations.length}
                </span>
              </div>

              {conversations.length > 0 && (
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="absolute left-gutter-sm text-on-surface-subtle pointer-events-none"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search conversations..."
                    aria-label="Search recent conversations"
                    className="w-full rounded-md bg-surface-elevated border border-outline-subtle pl-7 pr-gutter-sm py-1.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-subtle focus:border-primary-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1 max-h-60 overflow-y-auto pr-0.5">
                {filteredConversations.map((conv) => {
                  const isSelected = activePage === 'agent' && conv.id === activeConvId;
                  const isEditing = editingId === conv.id;
                  return (
                    <div
                      key={conv.id}
                      className={`group flex items-center justify-between gap-gutter-xs px-gutter-sm py-1.5 rounded-md border transition-colors duration-state-change ${
                        isSelected
                          ? 'bg-surface-elevated text-on-surface border-outline'
                          : 'border-transparent text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated/70'
                      }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename(conv.id);
                          }}
                          className="flex items-center gap-1 flex-1 min-w-0"
                        >
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="w-full bg-surface border border-primary-accent rounded px-1.5 py-0.5 font-body text-body-sm text-on-surface focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Save conversation title"
                            className="text-success p-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectConversation(conv.id);
                              setMobileOpen(false);
                            }}
                            title={conv.title}
                            className="flex items-center gap-gutter-sm min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <MessageSquare
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isSelected ? 'text-primary-accent' : 'text-on-surface-subtle'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="font-body text-body-sm truncate flex-1">{conv.title}</span>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <span className="font-mono text-mono-sm text-on-surface-subtle tabular-nums group-hover:hidden">
                              {conv.time}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(conv.id);
                                setEditingTitle(conv.title);
                              }}
                              aria-label={`Rename ${conv.title}`}
                              className="hidden group-hover:inline-flex focus-visible:inline-flex text-on-surface-subtle hover:text-on-surface p-1 rounded cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteConversation(conv)}
                              aria-label={`Delete ${conv.title}`}
                              className="hidden group-hover:inline-flex focus-visible:inline-flex text-on-surface-subtle hover:text-error p-1 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}

                {conversations.length === 0 && (
                  <div className="rounded-lg bg-surface border border-outline-subtle px-gutter-md py-gutter-lg flex flex-col items-center text-center gap-gutter-xs">
                    <div className="w-8 h-8 rounded-md bg-surface-elevated border border-outline-subtle flex items-center justify-center text-on-surface-subtle">
                      <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <p className="font-label text-label-sm text-on-surface">No conversations yet</p>
                    <p className="font-body text-label-sm text-on-surface-subtle">
                      Launch a session to save tool-using threads here.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onNewChat();
                        setMobileOpen(false);
                      }}
                      className="mt-1 inline-flex items-center gap-1 px-gutter-md py-1 rounded-md bg-surface-elevated border border-outline text-on-surface font-label text-label-sm hover:border-primary-accent transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Start Chat</span>
                    </button>
                  </div>
                )}

                {conversations.length > 0 && filteredConversations.length === 0 && (
                  <div className="rounded-lg bg-surface border border-outline-subtle px-gutter-sm py-gutter-md flex flex-col items-center text-center gap-1">
                    <p className="font-body text-body-sm text-on-surface-subtle">No matching conversations</p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="font-label text-label-sm text-primary-accent hover:underline cursor-pointer"
                    >
                      Clear search
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div
          className={`border-t border-outline-subtle ${
            isCompact ? 'p-gutter-md flex flex-col items-center gap-gutter-sm' : 'p-gutter-lg'
          }`}
        >
          {isCompact ? (
            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              aria-label="Account settings"
              title="Aarav Rao — Settings"
              className="w-9 h-9 rounded-full bg-surface-elevated border border-outline flex items-center justify-center font-label text-label-sm text-on-surface hover:border-primary-accent transition-colors cursor-pointer"
            >
              AR
            </button>
          ) : (
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-md min-w-0">
                <div className="w-9 h-9 rounded-full bg-surface-elevated border border-outline flex items-center justify-center font-label text-label-sm text-on-surface shrink-0">
                  AR
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-lg text-on-surface truncate">Aarav Rao</span>
                  <span className="font-label text-label-sm text-on-surface-subtle truncate">
                    AI Platform Lead
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleNavClick('settings')}
                aria-label="Account settings"
                title="Settings"
                className="w-8 h-8 rounded-md flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated transition-colors cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
