import { Trash2, X } from 'lucide-react';
import { useVizStore } from '@/core/store';

export function InspectorDrawer() {
  const doc = useVizStore((s) => s.doc);
  const selectedId = useVizStore((s) => s.selectedId);
  const setSelectedId = useVizStore((s) => s.setSelectedId);
  const updateNodeLabel = useVizStore((s) => s.updateNodeLabel);
  const updateCard = useVizStore((s) => s.updateCard);
  const deleteElement = useVizStore((s) => s.deleteElement);

  if (!selectedId) return null;

  const isRegion = selectedId.startsWith('region:');
  const rawId = isRegion ? selectedId.slice('region:'.length) : selectedId;
  const node = isRegion ? undefined : doc.nodes.find((n) => n.id === rawId);
  const region = isRegion ? doc.regions.find((r) => r.id === rawId) : undefined;

  if (!node && !region) return null;

  const cardMarkdown = doc.cards[rawId]?.markdown ?? '';

  return (
    <aside
      aria-label="Element inspector"
      className="absolute top-3 right-3 z-20 flex max-h-[calc(100%-1.5rem)] w-80 flex-col overflow-hidden rounded-lg border border-rule-strong bg-paper-card shadow-[0_12px_32px_-16px_rgba(20,20,19,0.28)]"
    >
      <div className="flex items-center justify-between border-b border-rule bg-paper-subtle/60 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">
            {node ? node.label : region?.label}
          </p>
          <p className="font-mono text-xs text-ink-muted">
            {isRegion ? `region:${rawId}` : `${node?.type}:${rawId}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          aria-label="Close inspector"
          className="rounded p-1 text-ink-muted transition-colors duration-150 hover:bg-paper-subtle hover:text-ink"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-sm">
        {node && (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="inspector-label"
                className="mb-1 block text-xs font-medium text-ink-muted"
              >
                Label
              </label>
              <input
                id="inspector-label"
                type="text"
                value={node.label}
                onChange={(e) => updateNodeLabel(node.id, e.target.value, node.platform)}
                className="w-full rounded-md border border-rule-strong bg-paper px-2.5 py-1.5 text-sm text-ink focus:border-cobalt focus:outline-none"
              />
            </div>

            {node.type !== 'primitive' && (
              <div>
                <label
                  htmlFor="inspector-platform"
                  className="mb-1 block text-xs font-medium text-ink-muted"
                >
                  Platform / runtime
                </label>
                <input
                  id="inspector-platform"
                  type="text"
                  value={node.platform ?? ''}
                  placeholder="e.g. Cloudflare Workers, Stripe"
                  onChange={(e) => updateNodeLabel(node.id, node.label, e.target.value)}
                  className="w-full rounded-md border border-rule-strong bg-paper px-2.5 py-1.5 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        <div>
          <label
            htmlFor="inspector-card"
            className="mb-1 block text-xs font-medium text-ink-muted"
          >
            Attached card (Markdown)
          </label>
          <textarea
            id="inspector-card"
            rows={6}
            value={cardMarkdown}
            placeholder="Write card notes, specs, or code snippets..."
            onChange={(e) => updateCard(rawId, e.target.value)}
            className="w-full resize-y rounded-md border border-rule-strong bg-paper p-2.5 font-mono text-xs leading-relaxed text-ink focus:border-cobalt focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-rule bg-paper-subtle/40 px-3.5 py-2">
        <button
          type="button"
          onClick={() => deleteElement(selectedId)}
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-red-700 transition-colors duration-150 hover:bg-red-50"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          Delete
        </button>
        <span className="text-xs text-ink-muted">Synced to .viz.md</span>
      </div>
    </aside>
  );
}
