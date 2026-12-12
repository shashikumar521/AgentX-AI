export type NavPage =
  | 'dashboard'
  | 'agent'
  | 'tools'
  | 'history'
  | 'docs'
  | 'settings';

export type ToolName = 'web_search' | 'calculator' | 'python_sandbox';

export interface ExecutionStep {
  id: string;
  event_type?: string;
  tool_name?: string | null;
  stepLabel: string;
  title: string;
  summary: string;
  status: 'Completed' | 'Running' | 'Failed';
  durationLabel: string;
  duration_ms?: number | null;
  timestamp: string;
  detailLabel?: string;
  payload?: unknown;
}

export interface ToolExecutionLog {
  id: string;
  executionId: string;
  stepOrder: number;
  toolName: string;
  toolInput: unknown;
  toolOutput: unknown;
  status: string;
  durationMs: number;
  errorMessage?: string | null;
  createdAt: string;
}

export interface ToolCallSummary {
  tool: ToolName;
  durationSec: number;
}

export interface GroundingSource {
  title: string;
  url: string;
  website?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  durationSec?: number;
  toolCalls?: ToolCallSummary[];
  sources?: GroundingSource[];
}

export interface Conversation {
  id: string;
  title: string;
  time: string;
  createdAt?: string;
  updatedAt?: string;
  messages: ChatMessage[];
  activitySteps: ExecutionStep[];
  activityDurationSec: number;
}

export interface ExecutionRecord {
  id: string;
  conversationId: string;
  task: string;
  finalResponse?: string | null;
  tools: string;
  calls: number;
  status: 'Successful' | 'Failed' | 'Running';
  errorMessage?: string | null;
  datetime: string;
  duration: string;
  durationMs?: number;
  events?: ExecutionStep[];
  toolLogs?: ToolExecutionLog[];
  payload: Record<string, unknown>;
}

export interface AgentSettings {
  theme: 'dark';
  autoExpandActivity: boolean;
  toolsEnabled: {
    web_search: boolean;
    calculator: boolean;
    python_sandbox: boolean;
  };
  maxExecutionSteps: number;
  toolTimeoutSeconds: number;
  errorHandling: 'retry' | 'fail';
}

export interface ServiceStatusItem {
  connected: boolean;
  provider: string;
  model?: string;
  message: string;
}

export interface HealthStatus {
  status: 'online' | 'degraded' | 'offline';
  modelProvider: string;
  modelName: string;
  modelConfigured: boolean;
  databaseProvider?: string;
  databaseConnected?: boolean;
  services: {
    llm: ServiceStatusItem;
    web_search: ServiceStatusItem;
    calculator: ServiceStatusItem;
    python_sandbox: ServiceStatusItem;
    database?: ServiceStatusItem;
  };
  availableTools: number;
  completedTasks: number;
  failedTasks?: number;
  totalExecutions: number;
  configWarnings?: string[];
}

export interface SearchResultItem {
  source_title: string;
  website_name: string;
  source_url: string;
  relevant_snippets: string[];
}

export interface ToolInfo {
  id: ToolName;
  name: string;
  description: string;
  status: string;
  available: boolean;
  reason?: string;
}
