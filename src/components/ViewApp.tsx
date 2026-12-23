import { useEffect, useState } from 'react';
import { Download, Play, Upload } from 'lucide-react';
import { useVizStore } from '@/core/store';
import { decodeShareHash } from '@/core/share';
import { downloadVizFile, uploadVizFile } from '@/core/storage';
import { DEFAULT_TEMPLATE } from '@/core/templates';
import { VizCanvas } from './canvas/VizCanvas';
import { FlowsBar } from './canvas/FlowsBar';
import { NarrativeOverlay } from './presentation/NarrativeOverlay';
import { TourHud } from './presentation/TourHud';
import { registerWebMcpTools } from '@/webmcp/adapter';

export default function ViewApp() {
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const doc = useVizStore((s) => s.doc);
  const markdown = useVizStore((s) => s.markdown);
  const filename = useVizStore((s) => s.filename);
  const tourActive = useVizStore((s) => s.tourActive);
  const loadMarkdownDocument = useVizStore((s) => s.loadMarkdownDocument);
  const startTour = useVizStore((s) => s.startTour);

  useEffect(() => {
    const controller = new AbortController();
    registerWebMcpTools(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.includes('doc=')) {
      const decoded = decodeShareHash(hash);
      if (decoded.ok) {
        setDecodeError(null);
        loadMarkdownDocument('shared.viz.md', decoded.markdown);
      } else {
        setDecodeError(decoded.error);
      }
    } else {
      loadMarkdownDocument(DEFAULT_TEMPLATE.filename, DEFAULT_TEMPLATE.markdown);
    }
  }, [loadMarkdownDocument]);

  // Automatically enter walkthrough mode once a document with tour steps loads
  useEffect(() => {
    if (doc.tour.length > 0 && !tourActive) {
      startTour(0);
    }
  }, [doc.meta.title, doc.tour.length]);

  const handleUpload = async () => {
    const result = await uploadVizFile();
    if (!result) return;
    setDecodeError(null);
    loadMarkdownDocument(result.filename, result.markdown);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper text-ink">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper-card px-4 py-2 text-sm">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="truncate text-sm font-semibold text-ink">{doc.meta.title}</h1>
          {doc.tour.length > 0 && (
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {doc.tour.length} steps
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUpload}
            className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink"
          >
            <Upload className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
            Upload .md
          </button>

          <button
            type="button"
            onClick={() => downloadVizFile(filename, markdown)}
            className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink"
          >
            <Download className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
            Download .md
          </button>

          {doc.tour.length > 0 && !tourActive && (
            <button
              type="button"
              onClick={() => startTour(0)}
              className="inline-flex items-center gap-1.5 rounded-md bg-cobalt px-3 py-1 text-sm font-medium text-white transition-colors duration-150 hover:bg-cobalt-hover"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={2} />
              Start Tour
            </button>
          )}
        </div>
      </div>

      {decodeError ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-lg border border-red-200 bg-paper-card p-6 text-center">
            <p className="text-base font-semibold text-ink">Could not open shared link</p>
            <p className="mt-2 text-sm text-ink-muted">{decodeError}</p>
            <button
              type="button"
              onClick={handleUpload}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-cobalt px-4 py-2 text-sm font-medium text-white hover:bg-cobalt-hover"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              Upload .viz.md file instead
            </button>
          </div>
        </div>
      ) : (
        <section aria-label="Walkthrough viewer" className="relative min-h-0 flex-1">
          <VizCanvas readOnly={true} />
          <FlowsBar readOnly={true} />
          <NarrativeOverlay />
          <TourHud allowExit={true} />
        </section>
      )}
    </div>
  );
}
