import { useMemo } from 'react';
import { FileText } from 'lucide-react';
import { getActiveTourSteps, useVizStore } from '@/core/store';
import { renderSafeMarkdown } from '@/core/markdown';

export function NarrativeOverlay() {
  const doc = useVizStore((s) => s.doc);
  const tourActive = useVizStore((s) => s.tourActive);
  const activeStepIndex = useVizStore((s) => s.activeStepIndex);
  const activeTourFlowId = useVizStore((s) => s.activeTourFlowId);

  const steps = useMemo(
    () => getActiveTourSteps(doc, activeTourFlowId),
    [doc, activeTourFlowId]
  );
  const activeFlow = activeTourFlowId
    ? doc.flows.find((f) => f.id === activeTourFlowId)
    : undefined;
  const step = tourActive ? steps[activeStepIndex] : undefined;

  const narrationHtml = useMemo(
    () => (step?.narration ? renderSafeMarkdown(step.narration) : ''),
    [step?.narration]
  );

  const openCard = step?.openCard ? doc.cards[step.openCard] : undefined;
  const cardHtml = useMemo(
    () => (openCard?.markdown ? renderSafeMarkdown(openCard.markdown) : ''),
    [openCard?.markdown]
  );

  if (!step) return null;

  return (
    <div className="pointer-events-none absolute inset-x-4 bottom-20 z-20 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
      {/* Main narration card */}
      <article
        aria-live="polite"
        className="pointer-events-auto max-w-lg rounded-lg border border-rule-strong bg-paper-card/96 p-4 shadow-[0_14px_36px_-18px_rgba(20,20,19,0.28)] backdrop-blur-sm"
      >
        <div className="flex items-baseline justify-between gap-4">
          <div className="min-w-0">
            {activeFlow && (
              <p
                className="mb-0.5 text-xs font-medium"
                style={{ color: activeFlow.color ?? '#1D4ED8' }}
              >
                {activeFlow.label}
              </p>
            )}
            <h2 className="text-base font-semibold text-ink">{step.title}</h2>
          </div>
          <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
            {activeStepIndex + 1} / {steps.length}
          </span>
        </div>

        {narrationHtml && (
          <div
            className="prose-paper mt-2 text-sm leading-relaxed text-ink-muted"
            dangerouslySetInnerHTML={{ __html: narrationHtml }}
          />
        )}
      </article>

      {/* Optional attached card surfaced for this step */}
      {openCard && cardHtml && (
        <aside
          aria-label={`Card for ${openCard.targetId}`}
          className="pointer-events-auto max-h-56 w-full max-w-sm overflow-y-auto rounded-lg border border-cobalt/35 bg-paper-card/96 p-4 shadow-[0_14px_36px_-18px_rgba(29,78,216,0.22)] backdrop-blur-sm"
        >
          <div className="mb-2 flex items-center gap-1.5 font-mono text-xs text-cobalt">
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>card:{openCard.targetId}</span>
          </div>
          <div
            className="prose-paper text-sm leading-relaxed text-ink"
            dangerouslySetInnerHTML={{ __html: cardHtml }}
          />
        </aside>
      )}
    </div>
  );
}
