import { useState } from 'react';
import { Eye, Layers, Play, Plus } from 'lucide-react';
import { useVizStore } from '@/core/store';

const FLOW_COLORS = ['#1D4ED8', '#DC2626', '#0F766E', '#7C3AED', '#D97706'];

interface FlowsBarProps {
  readOnly?: boolean;
}

export function FlowsBar({ readOnly = false }: FlowsBarProps) {
  const [creating, setCreating] = useState(false);
  const [newLabel, setNewLabel] = useState('');

  const flows = useVizStore((s) => s.doc.flows);
  const activeFlowIds = useVizStore((s) => s.activeFlowIds);
  const flowDisplayMode = useVizStore((s) => s.flowDisplayMode);
  const tourActive = useVizStore((s) => s.tourActive);
  const toggleFlow = useVizStore((s) => s.toggleFlow);
  const setActiveFlowIds = useVizStore((s) => s.setActiveFlowIds);
  const setFlowDisplayMode = useVizStore((s) => s.setFlowDisplayMode);
  const upsertFlow = useVizStore((s) => s.upsertFlow);
  const startTour = useVizStore((s) => s.startTour);

  if (flows.length === 0 && readOnly) return null;

  const handleCreateFlow = (e: React.SyntheticEvent) => {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    const slug =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `flow-${Date.now().toString(36).slice(-4)}`;
    const color = FLOW_COLORS[flows.length % FLOW_COLORS.length]!;
    upsertFlow({ id: slug, label, color, displayMode: 'isolate' });
    setActiveFlowIds([slug]);
    setNewLabel('');
    setCreating(false);
  };

  return (
    <div
      role="region"
      aria-label="Architecture flows"
      className="pointer-events-auto absolute top-3 left-1/2 z-20 flex max-w-[calc(100%-7rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-lg border border-rule-strong bg-paper-card/96 px-2.5 py-1.5 text-xs shadow-[0_8px_24px_-14px_rgba(20,20,19,0.25)] backdrop-blur-sm"
    >
      <span className="inline-flex items-center gap-1 pr-1 font-medium text-ink-muted">
        <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
        Flows
      </span>

      <button
        type="button"
        onClick={() => setActiveFlowIds([])}
        aria-pressed={activeFlowIds.length === 0}
        className={
          activeFlowIds.length === 0
            ? 'rounded-md bg-ink px-2 py-1 font-medium text-paper transition-colors duration-150'
            : 'rounded-md px-2 py-1 font-medium text-ink-muted transition-colors duration-150 hover:bg-paper-subtle hover:text-ink'
        }
      >
        Full Architecture
      </button>

      {flows.map((flow) => {
        const active = activeFlowIds.includes(flow.id);
        const color = flow.color ?? '#1D4ED8';
        return (
          <div
            key={flow.id}
            className={
              active
                ? 'inline-flex items-center rounded-md border bg-paper-subtle/90 transition-colors duration-150'
                : 'inline-flex items-center rounded-md border border-transparent hover:bg-paper-subtle transition-colors duration-150'
            }
            style={active ? { borderColor: color } : undefined}
          >
            <button
              type="button"
              onClick={() => toggleFlow(flow.id)}
              aria-pressed={active}
              className="inline-flex items-center gap-1.5 px-2 py-1 font-medium text-ink"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span>{flow.label}</span>
            </button>

            {flow.tour.length > 0 && !tourActive && (
              <button
                type="button"
                onClick={() => startTour(0, flow.id)}
                title={`Play ${flow.label} walkthrough (${flow.tour.length} steps)`}
                aria-label={`Play ${flow.label} walkthrough`}
                className="border-l border-rule px-1.5 py-1 text-ink-muted transition-colors duration-150 hover:text-cobalt"
              >
                <Play className="h-3 w-3" strokeWidth={2} />
              </button>
            )}
          </div>
        );
      })}

      {activeFlowIds.length > 0 && (
        <button
          type="button"
          onClick={() =>
            setFlowDisplayMode(flowDisplayMode === 'isolate' ? 'dim-others' : 'isolate')
          }
          title="Switch between isolating flow elements or dimming unrelated architecture"
          className="ml-1 inline-flex items-center gap-1 rounded-md border border-rule bg-paper px-2 py-1 font-mono text-[11px] text-ink-muted transition-colors duration-150 hover:border-ink hover:text-ink"
        >
          <Eye className="h-3 w-3" strokeWidth={1.75} />
          {flowDisplayMode === 'isolate' ? 'Isolate' : 'Dim others'}
        </button>
      )}

      {!readOnly && !tourActive && (
        creating ? (
          <form onSubmit={handleCreateFlow} className="inline-flex items-center gap-1 pl-1">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Flow name..."
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setCreating(false);
                  setNewLabel('');
                }
              }}
              className="w-28 rounded border border-cobalt bg-paper px-2 py-0.5 text-xs text-ink focus:outline-none"
            />
            <button
              type="submit"
              className="rounded bg-cobalt px-2 py-0.5 text-xs font-medium text-white hover:bg-cobalt-hover"
            >
              Add
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            title="Create a new workflow flow on this canvas"
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-rule-strong px-2 py-1 font-medium text-ink-muted transition-colors duration-150 hover:border-ink hover:text-ink"
          >
            <Plus className="h-3 w-3" strokeWidth={2} />
            Flow
          </button>
        )
      )}
    </div>
  );
}
