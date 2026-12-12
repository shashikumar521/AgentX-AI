import React, { useState } from 'react';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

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

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between px-gutter-lg py-gutter-md bg-surface-sidebar border-b border-outline-subtle sticky top-0 z-30">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded bg-surface-elevated text-on-surface border border-outline-subtle"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-gutter-sm">
            <div className="w-7 h-7 rounded bg-primary flex items-center justify-center text-on-primary">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="font-headline text-title-md text-on-surface whitespace-nowrap">AgentX AI</span>
          </div>
        </div>
        {activePage === 'agent' && onOpenMobileActivity ? (
          <button
            type="button"
            onClick={onOpenMobileActivity}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-surface-elevated border border-outline text-on-surface font-label text-label-sm whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-primary text-on-primary font-label text-label-sm whitespace-nowrap shrink-0"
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
          className="fixed inset-0 bg-surface/80 z-30 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Persistent Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-surface-sidebar border-r border-outline-subtle flex flex-col justify-between transform lg:translate-x-0 lg:static lg:min-h-screen shrink-0 transition-transform duration-surface-enter ease-surface-enter ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col gap-gutter-lg p-gutter-lg">
          {/* Brand */}
          <div className="flex items-center justify-between gap-gutter-sm">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-gutter-md text-left cursor-pointer"
            >
              <div className="w-9 h-9 rounded-md bg-primary flex items-center justify-center text-on-primary shrink-0">
                <Cpu className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-on-surface whitespace-nowrap">AgentX AI</span>
                <span className="font-body text-label-sm text-on-surface-subtle">Think Beyond. Execute Smarter.</span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-muted hover:text-on-surface"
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
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-accent transition-colors duration-state-change ease-state-change whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Chat</span>
          </button>

          {/* Main Navigation */}
          <nav aria-label="Main navigation" className="flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change text-left whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Recent Conversations */}
          <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-outline-subtle">
            <div className="flex items-center justify-between px-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-subtle">Recent Conversations</span>
              <span className="font-mono text-mono-sm text-on-surface-subtle tabular-nums">
                {filteredConversations.length}
              </span>
            </div>
            <div className="relative flex items-center">
              <span aria-hidden="true" className="absolute left-gutter-sm text-on-surface-subtle pointer-events-none">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded bg-surface-elevated border border-outline-subtle pl-7 pr-gutter-sm py-gutter-xs font-body text-body-sm text-on-surface placeholder:text-on-surface-subtle focus:border-primary-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs max-h-56 overflow-y-auto">
              {filteredConversations.map((conv) => {
                const isSelected = activePage === 'agent' && conv.id === activeConvId;
                const isEditing = editingId === conv.id;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center justify-between gap-gutter-xs px-gutter-sm py-gutter-xs rounded transition-colors duration-state-change ${
                      isSelected
                        ? 'bg-surface-elevated text-on-surface border border-outline-subtle'
                        : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated'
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
                          className="flex items-center gap-gutter-sm min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0 text-on-surface-subtle" aria-hidden="true" />
                          <span className="font-body text-body-sm truncate">{conv.title}</span>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(conv.id);
                              setEditingTitle(conv.title);
                            }}
                            aria-label={`Rename ${conv.title}`}
                            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-on-surface-subtle hover:text-on-surface p-1 transition-opacity cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteConversation(conv)}
                            aria-label={`Delete ${conv.title}`}
                            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-on-surface-subtle hover:text-error p-1 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
              {filteredConversations.length === 0 && (
                <p className="px-gutter-sm py-gutter-xs font-body text-body-sm text-on-surface-subtle">
                  {conversations.length === 0 ? 'No conversations yet.' : 'No conversations match filter.'}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* User Profile */}
        <div className="p-gutter-lg border-t border-outline-subtle">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-md min-w-0">
              <div className="w-9 h-9 rounded-full bg-surface-elevated border border-outline flex items-center justify-center font-label text-label-sm text-on-surface shrink-0">
                AR
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-lg text-on-surface truncate">Aarav Rao</span>
                <span className="font-label text-label-sm text-on-surface-subtle truncate">AI Platform Lead</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              aria-label="Account settings"
              className="w-8 h-8 rounded flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
