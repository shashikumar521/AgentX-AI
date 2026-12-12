import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Highlight, themes } from 'prism-react-renderer';

interface MarkdownRendererProps {
  content: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  return (
    <div className="flex flex-col gap-gutter-sm font-body text-body-md text-on-surface leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="text-body-md text-on-surface">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-on-surface">{children}</strong>,
          ul: ({ children }) => <ul className="list-disc pl-5 flex flex-col gap-1 text-on-surface">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5 flex flex-col gap-1 text-on-surface">{children}</ol>,
          li: ({ children }) => <li className="text-body-md text-on-surface">{children}</li>,
          a: ({ href, children }) => {
            const safeHref =
              href && (href.startsWith('https://') || href.startsWith('http://')) ? href : undefined;
            if (!safeHref) return <span>{children}</span>;
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noreferrer"
                className="text-primary-accent underline underline-offset-2 hover:text-on-primary-container"
              >
                {children}
              </a>
            );
          },
          code: ({ className, children, ...props }) => {
            const match = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
            const codeText = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || codeText.includes('\n');

            if (!isBlock) {
              return (
                <code
                  className="px-1.5 py-0.5 rounded bg-surface-elevated border border-outline-subtle font-mono text-mono-sm text-on-primary-container"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            const lang = match?.[1] || 'text';
            return (
              <div className="bg-surface border border-outline-subtle rounded-lg overflow-hidden my-1">
                <div className="flex items-center justify-between px-gutter-md py-gutter-xs bg-surface-elevated border-b border-outline-subtle">
                  <span className="font-mono text-mono-sm text-on-surface-muted">{lang}</span>
                  <span className="font-label text-label-sm text-on-surface-subtle">Code</span>
                </div>
                <Highlight theme={themes.nightOwl} code={codeText} language={lang}>
                  {({ style, tokens, getLineProps, getTokenProps }) => (
                    <pre
                      style={{ ...style, backgroundColor: 'transparent', margin: 0 }}
                      className="p-gutter-md font-mono text-mono-sm overflow-x-auto"
                    >
                      {tokens.map((line, i) => (
                        <div key={i} {...getLineProps({ line })}>
                          {line.map((token, key) => (
                            <span key={key} {...getTokenProps({ token })} />
                          ))}
                        </div>
                      ))}
                    </pre>
                  )}
                </Highlight>
              </div>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto border border-outline-subtle rounded-lg">
              <table className="w-full text-left border-collapse text-body-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="px-gutter-md py-gutter-xs bg-surface-elevated border-b border-outline-subtle font-label text-label-sm text-on-surface-muted">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-gutter-md py-gutter-xs border-b border-outline-subtle font-body text-body-sm text-on-surface">
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
