import { useVizStore } from '@/core/store';

export function MarkdownPane() {
  const markdown = useVizStore((s) => s.markdown);
  const parseErrors = useVizStore((s) => s.parseErrors);
  const setMarkdown = useVizStore((s) => s.setMarkdown);

  const lineCount = markdown.split('\n').length;

  return (
    <section
      aria-label="Markdown source editor"
      className="flex h-full min-h-0 flex-col bg-paper-card"
    >
      <div className="flex items-center justify-between border-b border-rule bg-paper-subtle/60 px-4 py-2 text-sm text-ink-muted">
        <label htmlFor="viz-md-editor" className="font-medium text-ink">
          Markdown source
        </label>
        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          {parseErrors.length === 0 ? (
            <span className="text-ink-muted">Valid .viz.md</span>
          ) : (
            <span className="font-medium text-red-700">
              {parseErrors.length} error{parseErrors.length === 1 ? '' : 's'}
            </span>
          )}
          <span>{lineCount} lines</span>
        </div>
      </div>

      {parseErrors.length > 0 && (
        <div
          role="alert"
          className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900"
        >
          <ul className="space-y-1">
            {parseErrors.slice(0, 3).map((err, idx) => (
              <li key={idx} className="font-mono">
                {err.section ? `[${err.section}] ` : ''}
                {err.line ? `L${err.line}: ` : ''}
                {err.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <textarea
        id="viz-md-editor"
        value={markdown}
        onChange={(e) => setMarkdown(e.target.value)}
        spellCheck={false}
        className="flex-1 resize-none bg-paper-card p-4 font-mono text-[13px] leading-relaxed text-ink focus:outline-none"
      />
    </section>
  );
}
