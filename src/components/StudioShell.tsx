import { useState } from 'react';

type ViewMode = 'split' | 'canvas' | 'markdown';

const STARTER_MARKDOWN = `---
viz: "0.1"
title: "AI Support Triage Architecture"
theme: "paper"
layout:
  engine: "elk"
  direction: "RIGHT"
---

# AI Support Triage Architecture

\`\`\`viz-graph
regions:
  - id: client
    label: "Customer Touchpoints"
  - id: edge
    label: "Cloudflare Edge & AI"

nodes:
  - id: portal
    type: wireframe
    region: client
    label: "Support Portal"
  - id: worker
    type: service
    region: edge
    label: "Ingest Worker"
    platform: "Cloudflare Workers"
  - id: triage
    type: agent
    region: edge
    label: "Triage Agent"
    platform: "Gemini API"

edges:
  - id: e1
    from: portal
    to: worker
    label: "POST /ticket"
    protocol: "HTTPS"
  - id: e2
    from: worker
    to: triage
    label: "Classify & Enrich"
\`\`\`

## card:portal
Collects structured bug reports, screenshots, and session context.

## tour
### step:ingest
\`\`\`yaml
title: "Edge Ingestion"
target: ["portal", "worker"]
highlightEdges: ["e1"]
effect: "spotlight"
\`\`\`
Requests arrive at the Cloudflare Worker over HTTPS for validation and PII scrubbing.
`;

export default function StudioShell() {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [markdown, setMarkdown] = useState(STARTER_MARKDOWN);

  const lineCount = markdown.split('\n').length;

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper text-ink">
      {/* Studio utility bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper-card px-4 py-2.5 text-sm">
        <div className="flex items-center gap-3">
          <span className="font-mono font-medium text-ink">untitled.viz.md</span>
          <span className="text-ink-muted">Phase 0 shell</span>
        </div>

        {/* Connected segmented control for workspace mode */}
        <div
          role="radiogroup"
          aria-label="Workspace view mode"
          className="inline-flex rounded-md border border-rule bg-paper-subtle p-0.5"
        >
          {(['canvas', 'split', 'markdown'] as const).map((mode) => {
            const active = viewMode === mode;
            const label =
              mode === 'canvas' ? 'Canvas' : mode === 'split' ? 'Split' : 'Markdown';
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setViewMode(mode)}
                className={
                  active
                    ? 'rounded px-3 py-1 text-sm font-medium bg-paper-card text-ink shadow-xs transition-colors duration-150'
                    : 'rounded px-3 py-1 text-sm font-medium text-ink-muted transition-colors duration-150 hover:text-ink'
                }
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main split workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {viewMode !== 'markdown' && (
          <section
            aria-label="Infinite canvas workspace"
            className="paper-grid relative flex min-h-0 flex-1 flex-col items-center justify-center p-6"
          >
            <div className="max-w-md rounded-lg border border-rule bg-paper-card p-6 text-center shadow-xs">
              <h1 className="text-base font-semibold text-ink">
                Infinite canvas ready for Phase 1
              </h1>
              <p className="mt-2 text-sm text-ink-muted">
                This workspace mounts the React Flow canvas, ELKjs Web Worker layout, wireframe presets, freeform primitives, and camera walkthrough engine.
              </p>
            </div>
          </section>
        )}

        {viewMode !== 'canvas' && (
          <section
            aria-label="Markdown source editor"
            className={
              viewMode === 'split'
                ? 'flex min-h-0 flex-1 flex-col border-t border-rule bg-paper-card lg:max-w-lg lg:border-t-0 lg:border-l'
                : 'flex min-h-0 flex-1 flex-col bg-paper-card'
            }
          >
            <div className="flex items-center justify-between border-b border-rule bg-paper-subtle/60 px-4 py-2 text-sm text-ink-muted">
              <label htmlFor="viz-md-input" className="font-medium text-ink">
                Markdown source
              </label>
              <span className="font-mono tabular-nums">{lineCount} lines</span>
            </div>
            <textarea
              id="viz-md-input"
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              spellCheck={false}
              className="flex-1 resize-none bg-paper-card p-4 font-mono text-[13px] leading-relaxed text-ink focus:outline-none"
            />
          </section>
        )}
      </div>

      {/* Bottom status / walkthrough bar */}
      <div className="flex items-center justify-between border-t border-rule bg-paper-subtle/70 px-4 py-2 text-sm text-ink-muted">
        <span>Theme: Paper</span>
        <span className="tabular-nums">WebMCP: Pending Phase 3 registration</span>
      </div>
    </div>
  );
}
