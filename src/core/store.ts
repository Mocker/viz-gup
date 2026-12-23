import { create } from 'zustand';
import { temporal } from 'zundo';
import type { VizDocument, VizEdge, VizNode, VizRegion, VizTourStep } from './schema';
import { parseVizMarkdown, type ParseDiagnostic } from './parser';
import { serializeVizMarkdown } from './serializer';
import { DEFAULT_TEMPLATE, type VizTemplate } from './templates';
import { computeDocumentLayout, type LayoutResult } from './layout';
import { saveDraftToIndexedDb } from './storage';

const initialParsed = parseVizMarkdown(DEFAULT_TEMPLATE.markdown);
const initialDoc: VizDocument = initialParsed.ok
  ? initialParsed.doc
  : {
      version: '0.1',
      meta: {
        title: 'Untitled',
        theme: 'paper',
        layout: { engine: 'elk', direction: 'RIGHT' },
      },
      regions: [],
      nodes: [],
      edges: [],
      cards: {},
      tour: [],
      layoutOverrides: { nodes: {}, regions: {} },
    };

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
  voiceoverEnabled: boolean;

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

  // Walkthrough controls
  startTour: (stepIndex?: number) => void;
  stopTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (index: number) => void;
  toggleTourPlaying: () => void;
  toggleVoiceover: () => void;
  addTourStep: (step: VizTourStep) => void;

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
      voiceoverEnabled: false,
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
        get().mutateDoc((doc) => ({
          ...doc,
          nodes: [...doc.nodes, node],
          layoutOverrides: position
            ? {
                ...doc.layoutOverrides,
                nodes: {
                  ...doc.layoutOverrides.nodes,
                  [node.id]: { x: Math.round(position.x), y: Math.round(position.y) },
                },
              }
            : doc.layoutOverrides,
        }));
        set({ selectedId: node.id });
      },

      addRegion: (region) => {
        get().mutateDoc((doc) => ({
          ...doc,
          regions: [...doc.regions, region],
        }));
        set({ selectedId: `region:${region.id}` });
      },

      connectEdge: (edge) => {
        get().mutateDoc((doc) => {
          const exists = doc.edges.some(
            (e) => e.from === edge.from && e.to === edge.to && e.label === edge.label
          );
          if (exists) return doc;
          return {
            ...doc,
            edges: [...doc.edges, edge],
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

      startTour: (stepIndex = 0) => {
        const total = get().doc.tour.length;
        if (total === 0) return;
        const clamped = Math.max(0, Math.min(stepIndex, total - 1));
        set({
          tourActive: true,
          tourPlaying: false,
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
        const { doc, activeStepIndex } = get();
        if (doc.tour.length === 0) return;
        if (activeStepIndex + 1 < doc.tour.length) {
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
        const total = get().doc.tour.length;
        if (total === 0) return;
        set({
          tourActive: true,
          activeStepIndex: Math.max(0, Math.min(index, total - 1)),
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

      addTourStep: (step) => {
        get().mutateDoc((doc) => ({
          ...doc,
          tour: [...doc.tour, step],
        }));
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
