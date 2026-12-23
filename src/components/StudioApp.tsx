import { useEffect, useRef, useState } from 'react';
import {
  Download,
  FolderOpen,
  LayoutGrid,
  Play,
  Redo2,
  Save,
  Share2,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import { useVizStore } from '@/core/store';
import { VIZ_TEMPLATES } from '@/core/templates';
import { buildShareUrl } from '@/core/share';
import {
  downloadTextFile,
  exportToJsonCanvas,
  exportToSvg,
  importFromJsonCanvas,
} from '@/core/export';
import { serializeVizMarkdown } from '@/core/serializer';
import {
  downloadVizFile,
  loadDraftFromIndexedDb,
  openLocalVizFile,
  saveLocalVizFile,
  supportsFileSystemAccess,
  uploadVizFile,
  type FileSystemFileHandleLike,
} from '@/core/storage';
import { registerWebMcpTools, type WebMcpRegistrationStatus } from '@/webmcp/adapter';
import { VizCanvas } from './canvas/VizCanvas';
import { FlowsBar } from './canvas/FlowsBar';
import { MarkdownPane } from './editor/MarkdownPane';
import { InspectorDrawer } from './editor/InspectorDrawer';
import { ToolConsole } from './editor/ToolConsole';
import { NarrativeOverlay } from './presentation/NarrativeOverlay';
import { TourHud } from './presentation/TourHud';

type ViewMode = 'canvas' | 'split' | 'markdown' | 'tools';

export default function StudioApp() {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [statusIsError, setStatusIsError] = useState<boolean>(false);
  const [mcpStatus, setMcpStatus] = useState<WebMcpRegistrationStatus>({
    supported: false,
    surface: 'none',
    toolCount: 0,
  });
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);

  const doc = useVizStore((s) => s.doc);
  const layout = useVizStore((s) => s.layout);
  const markdown = useVizStore((s) => s.markdown);
  const filename = useVizStore((s) => s.filename);
  const dirty = useVizStore((s) => s.dirty);
  const isLayingOut = useVizStore((s) => s.isLayingOut);
  const tourActive = useVizStore((s) => s.tourActive);
  const activeAgentTool = useVizStore((s) => s.activeAgentTool);
  const loadMarkdownDocument = useVizStore((s) => s.loadMarkdownDocument);
  const loadTemplate = useVizStore((s) => s.loadTemplate);
  const runAutoLayout = useVizStore((s) => s.runAutoLayout);
  const refreshLayout = useVizStore((s) => s.refreshLayout);
  const addNode = useVizStore((s) => s.addNode);
  const addRegion = useVizStore((s) => s.addRegion);
  const markSaved = useVizStore((s) => s.markSaved);
  const startTour = useVizStore((s) => s.startTour);
  const stopTour = useVizStore((s) => s.stopTour);

  // Register WebMCP tools on document.modelContext with AbortSignal cleanup
  useEffect(() => {
    const controller = new AbortController();
    const status = registerWebMcpTools(controller.signal);
    setMcpStatus(status);
    return () => controller.abort();
  }, []);

  // Restore draft from IndexedDB on mount and compute initial ELK layout
  useEffect(() => {
    let active = true;
    (async () => {
      const draft = await loadDraftFromIndexedDb();
      if (!active) return;
      if (draft && draft.markdown.trim().length > 0) {
        loadMarkdownDocument(draft.filename, draft.markdown);
      } else {
        await refreshLayout();
      }
    })();
    return () => {
      active = false;
    };
  }, [loadMarkdownDocument, refreshLayout]);

  const showNotice = (msg: string, isError = false) => {
    setStatusMessage(msg);
    setStatusIsError(isError);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? '' : prev));
    }, isError ? 5200 : 2800);
  };

  const handleUploadMd = async () => {
    try {
      const result = await uploadVizFile();
      if (!result) return;
      fileHandleRef.current = null;
      loadMarkdownDocument(result.filename, result.markdown);
      showNotice(`Loaded ${result.filename}`);
    } catch {
      showNotice('Could not read file', true);
    }
  };

  const handleDownloadMd = () => {
    downloadVizFile(filename, markdown);
    markSaved(filename);
    showNotice(`Downloaded ${filename}`);
  };

  const handleDiskOpen = async () => {
    try {
      const result = await openLocalVizFile();
      if (!result) return;
      fileHandleRef.current = result.handle;
      loadMarkdownDocument(result.filename, result.markdown);
      showNotice(`Opened ${result.filename}`);
    } catch {
      showNotice('Could not open local file', true);
    }
  };

  const handleDiskSave = async () => {
    try {
      const result = await saveLocalVizFile(filename, markdown, fileHandleRef.current, false);
      if (!result) return;
      fileHandleRef.current = result.handle;
      markSaved(result.filename);
      showNotice(`Saved ${result.filename}`);
    } catch {
      showNotice('Could not save file', true);
    }
  };

  const handleExportAction = async (action: string) => {
    if (!action) return;
    const baseName = filename.replace(/\.viz\.md$|\.md$/i, '') || 'diagram';

    if (action === 'svg') {
      const svg = exportToSvg(doc, layout);
      downloadTextFile(`${baseName}.svg`, svg, 'image/svg+xml;charset=utf-8');
      showNotice(`Exported ${baseName}.svg`);
    } else if (action === 'json-canvas') {
      const json = exportToJsonCanvas(doc, layout);
      downloadTextFile(`${baseName}.canvas`, json, 'application/json;charset=utf-8');
      showNotice(`Exported ${baseName}.canvas`);
    } else if (action === 'import-canvas') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.canvas,application/json';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        const text = await file.text();
        const imported = importFromJsonCanvas(text, file.name.replace(/\.canvas$/i, ''));
        if (!imported.ok) {
          showNotice(imported.error, true);
          return;
        }
        const md = serializeVizMarkdown(imported.doc);
        fileHandleRef.current = null;
        loadMarkdownDocument(`${file.name.replace(/\.canvas$/i, '')}.viz.md`, md);
        showNotice(`Imported ${file.name}`);
      };
      input.click();
    }
  };

  const handleShareLink = async () => {
    const encoded = buildShareUrl(markdown, window.location.origin);
    if (!encoded.ok || !encoded.url) {
      showNotice(
        encoded.ok ? 'Could not build share link' : encoded.message,
        true
      );
      return;
    }

    try {
      await navigator.clipboard.writeText(encoded.url);
      const kb = (encoded.encodedBytes / 1024).toFixed(1);
      showNotice(`Copied share link (${kb} KB / 16 KB cap)`);
    } catch {
      window.open(encoded.url, '_blank', 'noopener,noreferrer');
      showNotice('Opened shareable preview in new tab');
    }
  };

  const handleInsertElement = (kind: string) => {
    if (!kind) return;
    const suffix = Date.now().toString(36).slice(-4);
    const basePos = {
      x: 80 + (doc.nodes.length % 4) * 32,
      y: 80 + (doc.nodes.length % 4) * 28,
    };

    switch (kind) {
      case 'service':
        addNode({ id: `service-${suffix}`, type: 'service', label: 'New Service', platform: 'Cloudflare' }, basePos);
        break;
      case 'platform':
        addNode({ id: `platform-${suffix}`, type: 'platform', label: 'External Platform', platform: 'SaaS' }, basePos);
        break;
      case 'agent':
        addNode({ id: `agent-${suffix}`, type: 'agent', label: 'AI Agent', platform: 'Gemini' }, basePos);
        break;
      case 'wireframe-browser':
        addNode(
          {
            id: `screen-${suffix}`,
            type: 'wireframe',
            label: 'Web Screen',
            wireframeSpec: { preset: 'browser', elements: ['Navigation', 'Content', 'Submit'] },
          },
          basePos
        );
        break;
      case 'wireframe-mobile':
        addNode(
          {
            id: `mobile-${suffix}`,
            type: 'wireframe',
            label: 'Mobile View',
            wireframeSpec: { preset: 'mobile', elements: ['Header', 'List', 'Action'] },
          },
          basePos
        );
        break;
      case 'primitive-sticky':
        addNode(
          {
            id: `sticky-${suffix}`,
            type: 'primitive',
            label: 'Annotation note',
            primitiveSpec: { kind: 'sticky', fill: '#FEF3C7' },
          },
          basePos
        );
        break;
      case 'primitive-rect':
        addNode(
          {
            id: `box-${suffix}`,
            type: 'primitive',
            label: 'Wireframe Box',
            primitiveSpec: { kind: 'rounded', strokeStyle: 'dashed' },
          },
          basePos
        );
        break;
      case 'region':
        addRegion({
          id: `region-${suffix}`,
          label: 'New Region',
          color: '#1D4ED8',
        });
        break;
    }
  };

  const handleUndo = () => {
    useVizStore.temporal.getState().undo();
    void refreshLayout();
  };

  const handleRedo = () => {
    useVizStore.temporal.getState().redo();
    void refreshLayout();
  };

  const hasFsAccess = supportsFileSystemAccess();
  const hasTour = doc.tour.length > 0 || doc.flows.some((f) => f.tour.length > 0);

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper text-ink">
      {/* Compact Studio toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper-card px-4 py-2 text-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUploadMd}
            title="Upload a .viz.md or .md file"
            className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink"
          >
            <Upload className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
            Upload .md
          </button>

          <button
            type="button"
            onClick={handleDownloadMd}
            title="Download as .viz.md file"
            className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink"
          >
            <Download className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
            Download .md
          </button>

          {hasFsAccess && (
            <div className="inline-flex items-center rounded-md border border-rule bg-paper">
              <button
                type="button"
                onClick={handleDiskOpen}
                title="Open local file directly from disk"
                aria-label="Open from local disk"
                className="p-1.5 text-ink-muted transition-colors duration-150 hover:text-ink"
              >
                <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={handleDiskSave}
                title="Save directly back to disk"
                aria-label="Save to local disk"
                className="border-l border-rule p-1.5 text-ink-muted transition-colors duration-150 hover:text-ink"
              >
                <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <label className="sr-only" htmlFor="template-select">
            Load starter template
          </label>
          <select
            id="template-select"
            defaultValue=""
            onChange={(e) => {
              const tpl = VIZ_TEMPLATES.find((t) => t.id === e.target.value);
              if (tpl) {
                fileHandleRef.current = null;
                stopTour();
                loadTemplate(tpl);
                showNotice(`Loaded ${tpl.name}`);
              }
              e.target.value = '';
            }}
            className="rounded-md border border-rule bg-paper px-2 py-1 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="" disabled>
              Templates
            </option>
            {VIZ_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="insert-element-select">
            Insert canvas element
          </label>
          <select
            id="insert-element-select"
            defaultValue=""
            onChange={(e) => {
              handleInsertElement(e.target.value);
              e.target.value = '';
            }}
            className="rounded-md border border-rule bg-paper px-2 py-1 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="" disabled>
              + Insert
            </option>
            <optgroup label="Architecture">
              <option value="service">Service node</option>
              <option value="platform">Platform node</option>
              <option value="agent">AI Agent node</option>
              <option value="region">Region container</option>
            </optgroup>
            <optgroup label="Wireframes">
              <option value="wireframe-browser">Browser wireframe</option>
              <option value="wireframe-mobile">Mobile wireframe</option>
            </optgroup>
            <optgroup label="Primitives">
              <option value="primitive-sticky">Sticky note</option>
              <option value="primitive-rect">Dashed box</option>
            </optgroup>
          </select>

          <label className="sr-only" htmlFor="export-select">
            Export or import format
          </label>
          <select
            id="export-select"
            defaultValue=""
            onChange={(e) => {
              void handleExportAction(e.target.value);
              e.target.value = '';
            }}
            className="rounded-md border border-rule bg-paper px-2 py-1 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="" disabled>
              Export
            </option>
            <option value="svg">Export SVG (.svg)</option>
            <option value="json-canvas">Export JSON Canvas (.canvas)</option>
            <option value="import-canvas">Import JSON Canvas (.canvas)</option>
          </select>

          <button
            type="button"
            onClick={() => void runAutoLayout()}
            disabled={isLayingOut}
            title="Run ELKjs auto-layout"
            className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink disabled:opacity-50"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
            Layout
          </button>

          <div className="inline-flex items-center rounded-md border border-rule bg-paper">
            <button
              type="button"
              onClick={handleUndo}
              aria-label="Undo"
              className="p-1.5 text-ink-muted transition-colors duration-150 hover:text-ink"
            >
              <Undo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              aria-label="Redo"
              className="border-l border-rule p-1.5 text-ink-muted transition-colors duration-150 hover:text-ink"
            >
              <Redo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleShareLink}
            title="Copy compressed client-side link (16 KB cap)"
            className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink"
          >
            <Share2 className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
            Share
          </button>

          <button
            type="button"
            onClick={() => {
              if (tourActive) {
                stopTour();
              } else {
                setViewMode('canvas');
                startTour(0);
              }
            }}
            disabled={!hasTour}
            title={
              hasTour
                ? 'Play interactive camera walkthrough'
                : 'Add a ## tour section in Markdown to enable'
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-cobalt px-3 py-1 text-sm font-medium text-white transition-colors duration-150 hover:bg-cobalt-hover disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={2} />
            {tourActive ? 'Exit' : 'Present'}
          </button>

          {/* Connected segmented control for workspace mode */}
          <div
            role="radiogroup"
            aria-label="Workspace view mode"
            className="inline-flex rounded-md border border-rule bg-paper-subtle p-0.5"
          >
            {(['canvas', 'split', 'markdown', 'tools'] as const).map((mode) => {
              const active = viewMode === mode;
              const label =
                mode === 'canvas'
                  ? 'Canvas'
                  : mode === 'split'
                    ? 'Split'
                    : mode === 'markdown'
                      ? 'Markdown'
                      : 'WebMCP';
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    if (mode === 'markdown' && tourActive) stopTour();
                    setViewMode(mode);
                  }}
                  className={
                    active
                      ? 'rounded bg-paper-card px-2.5 py-1 text-sm font-medium text-ink shadow-xs transition-colors duration-150'
                      : 'rounded px-2.5 py-1 text-sm font-medium text-ink-muted transition-colors duration-150 hover:text-ink'
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main split workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {viewMode !== 'markdown' && (
          <section
            aria-label="Infinite canvas workspace"
            className="relative min-h-0 flex-1"
          >
            <VizCanvas />
            <FlowsBar />

            {/* Live Agent Active indicator */}
            {activeAgentTool && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute top-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-cobalt bg-cobalt-tint px-3.5 py-1 text-xs font-medium text-cobalt shadow-xs"
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                <span className="font-mono">Agent running: {activeAgentTool}</span>
              </div>
            )}

            {!tourActive && <InspectorDrawer />}
            <NarrativeOverlay />
            <TourHud allowExit={true} />
          </section>
        )}

        {(viewMode === 'split' || viewMode === 'markdown') && (
          <div
            className={
              viewMode === 'split'
                ? 'flex min-h-0 flex-1 flex-col border-t border-rule lg:max-w-lg lg:border-t-0 lg:border-l'
                : 'flex min-h-0 flex-1 flex-col'
            }
          >
            <MarkdownPane />
          </div>
        )}

        {viewMode === 'tools' && (
          <div className="flex min-h-0 flex-1 flex-col border-t border-rule lg:max-w-md lg:border-t-0 lg:border-l">
            <ToolConsole mcpStatus={mcpStatus} />
          </div>
        )}
      </div>

      {/* Bottom status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-paper-subtle/70 px-4 py-1.5 text-xs text-ink-muted">
        <div className="flex items-center gap-3">
          <span className="font-mono text-ink">
            {filename}
            {dirty ? ' *' : ''}
          </span>
          <span className="tabular-nums">
            {doc.regions.length} regions · {doc.nodes.length} nodes · {doc.edges.length} edges
            {doc.flows.length > 0 ? ` · ${doc.flows.length} flows` : ''}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {statusMessage && (
            <span className={statusIsError ? 'font-medium text-red-700' : 'font-medium text-cobalt'}>
              {statusMessage}
            </span>
          )}
          <span className="font-mono">
            {mcpStatus.supported
              ? `WebMCP: ${mcpStatus.toolCount} tools live`
              : 'WebMCP: ready'}
          </span>
        </div>
      </div>
    </div>
  );
}
