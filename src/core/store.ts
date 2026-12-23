import { create } from 'zustand';
import { temporal } from 'zundo';
import type {
  VizDocument,
  VizEdge,
  VizFlow,
  VizNode,
  VizRegion,
  VizTourStep,
} from './schema';
import { parseVizMarkdown, type ParseDiagnostic } from './parser';
import { serializeVizMarkdown } from './serializer';
import { DEFAULT_TEMPLATE, type VizTemplate } from './templates';
import { computeDocumentLayout, type LayoutResult } from './layout';
import { saveDraftToIndexedDb } from './storage';

const initialParsed = parseVizMarkdown(DEFAULT_TEMPLATE.markdown);
const initialDoc: VizDocument = initialParsed.ok
  ? initialParsed.doc
  : {
      version: '0.2',
      meta: {
        title: 'Untitled',
        theme: 'paper',
        layout: { engine: 'elk', direction: 'RIGHT' },
      },
      regions: [],
      nodes: [],
      edges: [],
      flows: [],
      cards: {},
      tour: [],
      layoutOverrides: { nodes: {}, regions: {} },
    };

export function getActiveTourSteps(
  doc: VizDocument,
  activeTourFlowId: string | null
): VizTourStep[] {
  if (activeTourFlowId) {
    const flow = doc.flows.find((f) => f.id === activeTourFlowId);
    if (flow) return flow.tour;
  }
  return doc.tour;
}

export interface FocusRequest {
  target: string[];
  padding?: number;
  transitionMs?: number;
  nonce: number;
}

export interface ToolLogEntry {
  id: string;
  toolName: string;
  input: unknown;
  output: unknown;
  ok: boolean;
  durationMs: number;
  timestamp: number;
}

export interface VizStoreState {
  doc: VizDocument;
  markdown: string;
  parseErrors: ParseDiagnostic[];
  filename: string;
  dirty: boolean;
  selectedId: string | null;
  layout: LayoutResult;
  isLayingOut: boolean;

  // Phase 2: Walkthrough presentation state
  tourActive: boolean;
  tourPlaying: boolean;
  activeStepIndex: number;
  activeTourFlowId: string | null;
  voiceoverEnabled: boolean;

  // Phase 3.5: Flows filtering state
  activeFlowIds: string[];
  flowDisplayMode: 'isolate' | 'dim-others';

  // Phase 3: WebMCP camera focus & live agent feedback
  focusRequest: FocusRequest | null;
  activeAgentTool: string | null;
  toolLogs: ToolLogEntry[];

  setMarkdown: (markdown: string) => void;
  loadMarkdownDocument: (filename: string, markdown: string) => void;
  loadTemplate: (template: VizTemplate) => void;
  mutateDoc: (updater: (doc: VizDocument) => VizDocument) => void;
  pinNodePosition: (id: string, x: number, y: number, width?: number, height?: number) => void;
  pinRegionPosition: (id: string, x: number, y: number, width?: number, height?: number) => void;
  runAutoLayout: () => Promise<void>;
  refreshLayout: () => Promise<void>;
  addNode: (node: VizNode, position?: { x: number; y: number }) => void;
  addRegion: (region: VizRegion) => void;
  connectEdge: (edge: VizEdge) => void;
  updateNodeLabel: (id: string, label: string, platform?: string) => void;
  updateCard: (targetId: string, markdown: string) => void;
  deleteElement: (id: string) => void;
  setSelectedId: (id: string | null) => void;
  markSaved: (filename?: string) => void;

  // Walkthrough controls (supports overview or per-flow tour)
  startTour: (stepIndex?: number, flowId?: string | null) => void;
  stopTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (index: number) => void;
  toggleTourPlaying: () => void;
  toggleVoiceover: () => void;
  addTourStep: (step: VizTourStep, flowId?: string | null) => void;

  // Flows controls
  toggleFlow: (flowId: string) => void;
  setActiveFlowIds: (flowIds: string[]) => void;
  setFlowDisplayMode: (mode: 'isolate' | 'dim-others') => void;
  upsertFlow: (flow: Omit<VizFlow, 'tour'> & { tour?: VizTourStep[] }) => void;
  deleteFlow: (flowId: string) => void;
  toggleElementFlow: (elementId: string, flowId: string) => void;

  // WebMCP helpers
  requestCameraFocus: (target: string[], padding?: number, transitionMs?: number) => void;
  setActiveAgentTool: (toolName: string | null) => void;
  appendToolLog: (entry: ToolLogEntry) => void;
  clearToolLogs: () => void;
}

let draftSaveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleDraftSave(filename: string, markdown: string) {
  if (typeof window === 'undefined') return;
  if (draftSaveTimer) clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(() => {
    void saveDraftToIndexedDb(filename, markdown);
  }, 400);
}

export const useVizStore = create<VizStoreState>()(
  temporal(
    (set, get) => ({
      doc: initialDoc,
      markdown: DEFAULT_TEMPLATE.markdown,
      parseErrors: [],
      filename: DEFAULT_TEMPLATE.filename,
      dirty: false,
      selectedId: null,
      layout: { nodes: {}, regions: {} },
      isLayingOut: false,
      tourActive: false,
      tourPlaying: false,
      activeStepIndex: 0,
      activeTourFlowId: null,
      voiceoverEnabled: false,
      activeFlowIds: [],
      flowDisplayMode: 'isolate',
      focusRequest: null,
      activeAgentTool: null,
      toolLogs: [],

      setMarkdown: (markdown) => {
        const result = parseVizMarkdown(markdown);
        const filename = get().filename;
        scheduleDraftSave(filename, markdown);

        if (result.ok) {
          set({
            markdown,
            doc: result.doc,
            parseErrors: [],
            dirty: true,
          });
          void get().refreshLayout();
        } else {
          set({
            markdown,
            parseErrors: result.errors,
            dirty: true,
          });
        }
      },

      loadMarkdownDocument: (filename, markdown) => {
        const result = parseVizMarkdown(markdown);
        scheduleDraftSave(filename, markdown);
        if (result.ok) {
          set({
            filename,
            markdown,
            doc: result.doc,
            parseErrors: [],
            dirty: false,
            selectedId: null,
            activeFlowIds: [],
            activeTourFlowId: null,
            tourActive: false,
            tourPlaying: false,
          });
          void get().refreshLayout();
        } else {
          set({
            filename,
            markdown,
            parseErrors: result.errors,
            dirty: false,
          });
        }
      },

      loadTemplate: (template) => {
        get().loadMarkdownDocument(template.filename, template.markdown);
      },

      mutateDoc: (updater) => {
        const nextDoc = updater(get().doc);
        const nextMarkdown = serializeVizMarkdown(nextDoc);
        scheduleDraftSave(get().filename, nextMarkdown);
        set({
          doc: nextDoc,
          markdown: nextMarkdown,
          parseErrors: [],
          dirty: true,
        });
        void get().refreshLayout();
      },

      pinNodePosition: (id, x, y, width, height) => {
        const currentDoc = get().doc;
        const prev = currentDoc.layoutOverrides.nodes[id];
        const nextDoc: VizDocument = {
          ...currentDoc,
          layoutOverrides: {
            ...currentDoc.layoutOverrides,
            nodes: {
              ...currentDoc.layoutOverrides.nodes,
              [id]: {
                x: Math.round(x),
                y: Math.round(y),
                width: width ?? prev?.width,
                height: height ?? prev?.height,
              },
            },
          },
        };
        const nextMarkdown = serializeVizMarkdown(nextDoc);
        scheduleDraftSave(get().filename, nextMarkdown);
        const prevLayoutBox = get().layout.nodes[id];
        set({
          doc: nextDoc,
          markdown: nextMarkdown,
          dirty: true,
          layout: {
            ...get().layout,
            nodes: {
              ...get().layout.nodes,
              [id]: {
                x: Math.round(x),
                y: Math.round(y),
                width: width ?? prevLayoutBox?.width ?? 200,
                height: height ?? prevLayoutBox?.height ?? 88,
              },
            },
          },
        });
      },

      pinRegionPosition: (id, x, y, width, height) => {
        const currentDoc = get().doc;
        const prev = currentDoc.layoutOverrides.regions[id];
        const nextDoc: VizDocument = {
          ...currentDoc,
          layoutOverrides: {
            ...currentDoc.layoutOverrides,
            regions: {
              ...currentDoc.layoutOverrides.regions,
              [id]: {
                x: Math.round(x),
                y: Math.round(y),
                width: width ?? prev?.width,
                height: height ?? prev?.height,
              },
            },
          },
        };
        const nextMarkdown = serializeVizMarkdown(nextDoc);
        scheduleDraftSave(get().filename, nextMarkdown);
        const prevLayoutBox = get().layout.regions[id];
        set({
          doc: nextDoc,
          markdown: nextMarkdown,
          dirty: true,
          layout: {
            ...get().layout,
            regions: {
              ...get().layout.regions,
              [id]: {
                x: Math.round(x),
                y: Math.round(y),
                width: width ?? prevLayoutBox?.width ?? 260,
                height: height ?? prevLayoutBox?.height ?? 180,
              },
            },
          },
        });
      },

      runAutoLayout: async () => {
        const currentDoc = get().doc;
        const clearedDoc: VizDocument = {
          ...currentDoc,
          layoutOverrides: { nodes: {}, regions: {} },
        };
        const nextMarkdown = serializeVizMarkdown(clearedDoc);
        scheduleDraftSave(get().filename, nextMarkdown);
        set({
          doc: clearedDoc,
          markdown: nextMarkdown,
          dirty: true,
          isLayingOut: true,
        });
        const layout = await computeDocumentLayout(clearedDoc);
        set({ layout, isLayingOut: false });
      },

      refreshLayout: async () => {
        set({ isLayingOut: true });
        const layout = await computeDocumentLayout(get().doc);
        set({ layout, isLayingOut: false });
      },

      addNode: (node, position) => {
        const activeFlows = get().activeFlowIds;
        const enrichedNode: VizNode =
          activeFlows.length > 0 && (!node.flows || node.flows.length === 0)
            ? { ...node, flows: [...activeFlows] }
            : node;

        get().mutateDoc((doc) => ({
          ...doc,
          nodes: [...doc.nodes, enrichedNode],
          layoutOverrides: position
            ? {
                ...doc.layoutOverrides,
                nodes: {
                  ...doc.layoutOverrides.nodes,
                  [enrichedNode.id]: { x: Math.round(position.x), y: Math.round(position.y) },
                },
              }
            : doc.layoutOverrides,
        }));
        set({ selectedId: enrichedNode.id });
      },

      addRegion: (region) => {
        get().mutateDoc((doc) => ({
          ...doc,
          regions: [...doc.regions, region],
        }));
        set({ selectedId: `region:${region.id}` });
      },

      connectEdge: (edge) => {
        const activeFlows = get().activeFlowIds;
        const enrichedEdge: VizEdge =
          activeFlows.length > 0 && (!edge.flows || edge.flows.length === 0)
            ? { ...edge, flows: [...activeFlows] }
            : edge;

        get().mutateDoc((doc) => {
          const exists = doc.edges.some(
            (e) =>
              e.from === enrichedEdge.from &&
              e.to === enrichedEdge.to &&
              e.label === enrichedEdge.label
          );
          if (exists) return doc;
          return {
            ...doc,
            edges: [...doc.edges, enrichedEdge],
          };
        });
      },

      updateNodeLabel: (id, label, platform) => {
        get().mutateDoc((doc) => ({
          ...doc,
          nodes: doc.nodes.map((n) =>
            n.id === id ? { ...n, label, ...(platform !== undefined ? { platform } : {}) } : n
          ),
        }));
      },

      updateCard: (targetId, markdown) => {
        get().mutateDoc((doc) => {
          const trimmed = markdown.trim();
          const nextCards = { ...doc.cards };
          if (!trimmed) {
            delete nextCards[targetId];
          } else {
            nextCards[targetId] = { targetId, markdown: trimmed };
          }
          return { ...doc, cards: nextCards };
        });
      },

      deleteElement: (id) => {
        if (id.startsWith('region:')) {
          const regionId = id.slice('region:'.length);
          get().mutateDoc((doc) => {
            const nextRegionOverrides = { ...doc.layoutOverrides.regions };
            delete nextRegionOverrides[regionId];
            return {
              ...doc,
              regions: doc.regions.filter((r) => r.id !== regionId),
              nodes: doc.nodes.map((n) =>
                n.region === regionId ? { ...n, region: undefined } : n
              ),
              layoutOverrides: {
                ...doc.layoutOverrides,
                regions: nextRegionOverrides,
              },
            };
          });
        } else {
          get().mutateDoc((doc) => {
            const nextNodeOverrides = { ...doc.layoutOverrides.nodes };
            delete nextNodeOverrides[id];
            const nextCards = { ...doc.cards };
            delete nextCards[id];
            return {
              ...doc,
              nodes: doc.nodes.filter((n) => n.id !== id),
              edges: doc.edges.filter((e) => e.from !== id && e.to !== id),
              cards: nextCards,
              layoutOverrides: {
                ...doc.layoutOverrides,
                nodes: nextNodeOverrides,
              },
            };
          });
        }
        set({ selectedId: null });
      },

      setSelectedId: (selectedId) => set({ selectedId }),

      markSaved: (filename) =>
        set((state) => ({
          dirty: false,
          filename: filename ?? state.filename,
        })),

      startTour: (stepIndex = 0, flowId = undefined) => {
        const { doc, activeFlowIds } = get();
        // If flowId not explicitly passed, prefer the single active flow if it has a tour
        let targetFlowId: string | null =
          flowId !== undefined
            ? flowId
            : activeFlowIds.length === 1
              ? activeFlowIds[0]!
              : null;

        let steps = getActiveTourSteps(doc, targetFlowId);
        if (steps.length === 0 && targetFlowId !== null) {
          targetFlowId = null;
          steps = doc.tour;
        }
        if (steps.length === 0) return;

        const clamped = Math.max(0, Math.min(stepIndex, steps.length - 1));
        set({
          tourActive: true,
          tourPlaying: false,
          activeTourFlowId: targetFlowId,
          activeFlowIds: targetFlowId ? [targetFlowId] : activeFlowIds,
          activeStepIndex: clamped,
          selectedId: null,
        });
      },

      stopTour: () =>
        set({
          tourActive: false,
          tourPlaying: false,
        }),

      nextStep: () => {
        const { doc, activeStepIndex, activeTourFlowId } = get();
        const steps = getActiveTourSteps(doc, activeTourFlowId);
        if (steps.length === 0) return;
        if (activeStepIndex + 1 < steps.length) {
          set({ activeStepIndex: activeStepIndex + 1 });
        } else {
          set({ tourPlaying: false });
        }
      },

      prevStep: () => {
        const { activeStepIndex } = get();
        if (activeStepIndex > 0) {
          set({ activeStepIndex: activeStepIndex - 1 });
        }
      },

      goToStep: (index) => {
        const { doc, activeTourFlowId } = get();
        const steps = getActiveTourSteps(doc, activeTourFlowId);
        if (steps.length === 0) return;
        set({
          tourActive: true,
          activeStepIndex: Math.max(0, Math.min(index, steps.length - 1)),
        });
      },

      toggleTourPlaying: () =>
        set((state) => ({
          tourActive: true,
          tourPlaying: !state.tourPlaying,
        })),

      toggleVoiceover: () =>
        set((state) => ({
          voiceoverEnabled: !state.voiceoverEnabled,
        })),

      addTourStep: (step, flowId = null) => {
        get().mutateDoc((doc) => {
          if (flowId) {
            const exists = doc.flows.some((f) => f.id === flowId);
            if (!exists) return doc;
            return {
              ...doc,
              flows: doc.flows.map((f) =>
                f.id === flowId
                  ? {
                      ...f,
                      tour: f.tour.some((s) => s.id === step.id)
                        ? f.tour.map((s) => (s.id === step.id ? step : s))
                        : [...f.tour, step],
                    }
                  : f
              ),
            };
          }
          return {
            ...doc,
            tour: doc.tour.some((s) => s.id === step.id)
              ? doc.tour.map((s) => (s.id === step.id ? step : s))
              : [...doc.tour, step],
          };
        });
      },

      toggleFlow: (flowId) =>
        set((state) => {
          const exists = state.activeFlowIds.includes(flowId);
          const next = exists
            ? state.activeFlowIds.filter((id) => id !== flowId)
            : [...state.activeFlowIds, flowId];
          return { activeFlowIds: next };
        }),

      setActiveFlowIds: (activeFlowIds) => set({ activeFlowIds }),

      setFlowDisplayMode: (flowDisplayMode) => set({ flowDisplayMode }),

      upsertFlow: (flow) => {
        get().mutateDoc((doc) => {
          const existing = doc.flows.find((f) => f.id === flow.id);
          const nextFlow: VizFlow = {
            id: flow.id,
            label: flow.label,
            description: flow.description ?? existing?.description,
            color: flow.color ?? existing?.color ?? '#1D4ED8',
            displayMode: flow.displayMode ?? existing?.displayMode ?? 'isolate',
            tour: flow.tour ?? existing?.tour ?? [],
          };
          return {
            ...doc,
            version: '0.2',
            flows: existing
              ? doc.flows.map((f) => (f.id === flow.id ? nextFlow : f))
              : [...doc.flows, nextFlow],
          };
        });
      },

      deleteFlow: (flowId) => {
        get().mutateDoc((doc) => ({
          ...doc,
          flows: doc.flows.filter((f) => f.id !== flowId),
          nodes: doc.nodes.map((n) =>
            n.flows ? { ...n, flows: n.flows.filter((f) => f !== flowId) } : n
          ),
          edges: doc.edges.map((e) =>
            e.flows ? { ...e, flows: e.flows.filter((f) => f !== flowId) } : e
          ),
          regions: doc.regions.map((r) =>
            r.flows ? { ...r, flows: r.flows.filter((f) => f !== flowId) } : r
          ),
        }));
        set((state) => ({
          activeFlowIds: state.activeFlowIds.filter((id) => id !== flowId),
          activeTourFlowId: state.activeTourFlowId === flowId ? null : state.activeTourFlowId,
        }));
      },

      toggleElementFlow: (elementId, flowId) => {
        const toggleList = (list?: string[]) => {
          const set = new Set(list ?? []);
          if (set.has(flowId)) set.delete(flowId);
          else set.add(flowId);
          return Array.from(set);
        };

        if (elementId.startsWith('region:')) {
          const regionId = elementId.slice('region:'.length);
          get().mutateDoc((doc) => ({
            ...doc,
            regions: doc.regions.map((r) =>
              r.id === regionId ? { ...r, flows: toggleList(r.flows) } : r
            ),
          }));
        } else {
          get().mutateDoc((doc) => ({
            ...doc,
            nodes: doc.nodes.map((n) =>
              n.id === elementId ? { ...n, flows: toggleList(n.flows) } : n
            ),
          }));
        }
      },

      requestCameraFocus: (target, padding, transitionMs) =>
        set({
          focusRequest: {
            target,
            padding,
            transitionMs,
            nonce: Date.now(),
          },
        }),

      setActiveAgentTool: (activeAgentTool) => set({ activeAgentTool }),

      appendToolLog: (entry) =>
        set((state) => ({
          toolLogs: [entry, ...state.toolLogs].slice(0, 40),
        })),

      clearToolLogs: () => set({ toolLogs: [] }),
    }),
    {
      limit: 50,
      partialize: (state) => ({
        doc: state.doc,
        markdown: state.markdown,
      }),
    }
  )
);
