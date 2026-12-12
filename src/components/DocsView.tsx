import React from 'react';
import { ArrowDown } from 'lucide-react';

export const DocsView: React.FC = () => {
  return (
    <main className="flex-1 min-w-0 px-gutter-lg py-gutter-xl lg:px-section lg:py-section">
      <div className="max-w-4xl mx-auto flex flex-col gap-section">
        <header className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Documentation</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            LangGraph + LangChain architecture, tool-calling lifecycle, FastAPI endpoints, and error recovery guidelines.
          </p>
        </header>

        {/* Introduction */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-on-surface">
            Introduction &amp; How AgentX AI Works
          </h2>
          <p className="font-body text-body-md text-on-surface-muted max-w-prose">
            AgentX AI is an autonomous agent platform powered by LangChain, LangGraph, and Groq tool-calling models. When a user submits a task, the LangGraph state machine decides whether the LLM can answer directly or must invoke one or more external tools iteratively.
          </p>
        </section>

        {/* Visual Architecture Diagram */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <h2 className="font-headline text-headline-md text-on-surface">System Architecture Diagram</h2>
          <div className="flex flex-col items-center gap-gutter-sm">
            <div className="w-full max-w-md bg-surface-elevated border border-outline rounded-lg px-gutter-lg py-gutter-md text-center font-title text-title-md text-on-surface">
              User Interface (React + TypeScript + Tailwind + React Router)
            </div>
            <ArrowDown className="w-4 h-4 text-primary-accent" aria-hidden="true" />
            <div className="w-full max-w-md bg-surface-elevated border border-outline rounded-lg px-gutter-lg py-gutter-md text-center font-title text-title-md text-on-surface">
              FastAPI + SQLAlchemy + PostgreSQL / SQLite (/api/agent/chat, /api/executions)
            </div>
            <ArrowDown className="w-4 h-4 text-primary-accent" aria-hidden="true" />
            <div className="w-full max-w-md bg-primary-container border border-primary-accent/40 rounded-lg px-gutter-lg py-gutter-md text-center font-title text-title-md text-on-primary-container">
              LangGraph StateGraph + Groq LLM (Tool-Calling Loop)
            </div>
            <ArrowDown className="w-4 h-4 text-primary-accent" aria-hidden="true" />
            <div className="w-full max-w-md bg-surface-elevated border border-outline rounded-lg px-gutter-lg py-gutter-md text-center font-title text-title-md text-on-surface">
              Integrated Execution Tools
            </div>
            <ArrowDown className="w-4 h-4 text-primary-accent" aria-hidden="true" />
            <div className="w-full max-w-lg grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
              <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md text-center font-mono text-mono-sm text-on-primary-container">
                Tavily Web Search
              </div>
              <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md text-center font-mono text-mono-sm text-secondary-accent">
                AST Calculator
              </div>
              <div className="bg-surface border border-outline-subtle rounded-lg p-gutter-md text-center font-mono text-mono-sm text-success">
                Python Sandbox
              </div>
            </div>
            <ArrowDown className="w-4 h-4 text-success" aria-hidden="true" />
            <div className="w-full max-w-md bg-success-container border border-success/40 rounded-lg px-gutter-lg py-gutter-md text-center font-title text-title-md text-on-success-container">
              Final Response + Persisted Execution Logs
            </div>
          </div>
        </section>

        {/* Tool Descriptions & Error Handling */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          <article className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">Tool Calling &amp; Multi-Step Tasks</h2>
            <p className="font-body text-body-sm text-on-surface-muted">
              Tools bind to the Groq reasoning model via LangChain structured schemas. Multi-step prompts (such as searching live exchange rates and converting amounts) loop across LangGraph nodes until the final answer is ready.
            </p>
          </article>
          <article className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">Error Handling &amp; Recovery</h2>
            <p className="font-body text-body-sm text-on-surface-muted">
              Timeouts, invalid math expressions, sandbox restrictions, and Tavily, Groq, or PostgreSQL failures surface explicit, sanitized error messages—never fabricated outputs.
            </p>
          </article>
        </section>

        {/* Available Tools & Example Workflows */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          <article className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">Available Tools</h2>
            <ul className="flex flex-col gap-gutter-xs font-body text-body-sm text-on-surface-muted">
              <li>
                <strong className="text-on-surface">Web Search:</strong> Tavily Search API retrieval with titles, URLs, and snippets.
              </li>
              <li>
                <strong className="text-on-surface">Calculator:</strong> Safe AST arithmetic evaluation supporting powers, percentages, and square roots.
              </li>
              <li>
                <strong className="text-on-surface">Python Sandbox:</strong> Isolated Python 3 execution with captured stdout/stderr, resource limits, and timeouts.
              </li>
            </ul>
          </article>
          <article className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">Example Workflows</h2>
            <ul className="flex flex-col gap-gutter-xs font-body text-body-sm text-on-surface-muted">
              <li>&quot;Research India&apos;s population and calculate 5% of it.&quot; (Search → Calc)</li>
              <li>&quot;Find USD to INR rate and convert 250 USD.&quot; (Search → Calc)</li>
              <li>&quot;Write and execute Python to find prime numbers.&quot; (Python Sandbox)</li>
            </ul>
          </article>
        </section>

        {/* API Endpoints & Tech Stack */}
        <section className="bg-surface-card border border-outline-subtle rounded-xl p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-on-surface">Backend API Integration Points</h2>
          <pre className="bg-surface border border-outline-subtle rounded-lg p-gutter-md font-mono text-mono-sm text-on-surface-muted overflow-x-auto">
{`GET    /api/health
GET    /api/agent/status
POST   /api/agent/chat
POST   /api/agent/chat/stream
GET    /api/executions
GET    /api/executions/:id
DELETE /api/executions/:id
GET    /api/tools
POST   /api/tools/search
POST   /api/tools/calculate
POST   /api/tools/python
GET    /api/conversations
POST   /api/conversations
PATCH  /api/conversations/:id
DELETE /api/conversations/:id
POST   /api/conversations/:id/clear`}
          </pre>
        </section>
      </div>
    </main>
  );
};
