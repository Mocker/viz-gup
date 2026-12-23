import { z } from 'zod';
import {
  NodeTypeSchema,
  PrimitiveSpecSchema,
  WireframeSpecSchema,
  type VizDocument,
} from '@/core/schema';
import { parseVizMarkdown } from '@/core/parser';
import { useVizStore } from '@/core/store';
import { getVizSkillContent } from './skill';

export interface WebMcpToolAnnotations {
  readOnlyHint?: boolean;
  consequentialHint?: boolean;
  untrustedContentHint?: boolean;
  debugging?: boolean;
}

export interface VizToolDefinition<
  TInput extends z.ZodType = z.ZodType,
  TOutput extends z.ZodType = z.ZodType,
> {
  name: string;
  description: string;
  inputSchema: TInput;
  outputSchema: TOutput;
  inputJsonSchema: Record<string, unknown>;
  outputJsonSchema: Record<string, unknown>;
  annotations: WebMcpToolAnnotations;
  execute: (input: z.infer<TInput>, signal?: AbortSignal) => Promise<z.infer<TOutput>>;
}

function defineTool<TInput extends z.ZodType, TOutput extends z.ZodType>(config: {
  name: string;
  description: string;
  inputSchema: TInput;
  outputSchema: TOutput;
  annotations: WebMcpToolAnnotations;
  execute: (input: z.infer<TInput>, signal?: AbortSignal) => Promise<z.infer<TOutput>>;
}): VizToolDefinition<TInput, TOutput> {
  return {
    ...config,
    inputJsonSchema: z.toJSONSchema(config.inputSchema) as Record<string, unknown>,
    outputJsonSchema: z.toJSONSchema(config.outputSchema) as Record<string, unknown>,
  };
}

const OkStatusSchema = z.object({
  ok: z.boolean(),
  message: z.string(),
});

export const VIZ_WEBMCP_TOOLS: VizToolDefinition[] = [
  defineTool({
    name: 'viz_get_skill',
    description:
      'Returns the official viz.gup.io agent skill and .viz.md v0.2 authoring specification (Flows, wireframes, primitives, walkthrough tours, and tool usage). Call this first before authoring or editing a diagram.',
    inputSchema: z.object({
      topic: z
        .enum(['all', 'format', 'example', 'tools', 'best-practices'])
        .optional()
        .default('all'),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      topic: z.string(),
      skillUrl: z.string(),
      markdown: z.string(),
    }),
    annotations: { readOnlyHint: true },
    async execute({ topic }) {
      return {
        ok: true,
        topic,
        skillUrl: 'https://viz.gup.io/SKILL.md',
        markdown: getVizSkillContent(topic),
      };
    },
  }),

  defineTool({
    name: 'viz_get_document',
    description: 'Returns the structured JSON representation of the active visualization.',
    inputSchema: z.object({
      includeLayout: z.boolean().optional().default(false),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      document: z.record(z.string(), z.unknown()),
    }),
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    async execute({ includeLayout }) {
      const { doc } = useVizStore.getState();
      const out = includeLayout
        ? doc
        : { ...doc, layoutOverrides: { nodes: {}, regions: {} } };
      return { ok: true, document: out as unknown as Record<string, unknown> };
    },
  }),

  defineTool({
    name: 'viz_get_markdown',
    description: 'Serializes and returns the full .viz.md Markdown source text.',
    inputSchema: z.object({}),
    outputSchema: z.object({
      ok: z.boolean(),
      filename: z.string(),
      markdown: z.string(),
    }),
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    async execute() {
      const { filename, markdown } = useVizStore.getState();
      return { ok: true, filename, markdown };
    },
  }),

  defineTool({
    name: 'viz_load_markdown',
    description: 'Parses, validates, and loads a complete .viz.md document onto the canvas.',
    inputSchema: z.object({
      markdown: z.string().min(1),
      filename: z.string().optional(),
      autoLayout: z.boolean().optional().default(true),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      message: z.string(),
      nodeCount: z.number().optional(),
      errors: z.array(z.string()).optional(),
    }),
    annotations: { readOnlyHint: false },
    async execute({ markdown, filename, autoLayout }) {
      const parsed = parseVizMarkdown(markdown);
      if (!parsed.ok) {
        return {
          ok: false,
          message: 'Markdown validation failed.',
          errors: parsed.errors.map((e) => e.message),
        };
      }
      const store = useVizStore.getState();
      store.loadMarkdownDocument(filename ?? store.filename, markdown);
      if (autoLayout) {
        await useVizStore.getState().runAutoLayout();
      }
      return {
        ok: true,
        message: `Loaded "${parsed.doc.meta.title}" with ${parsed.doc.nodes.length} nodes.`,
        nodeCount: parsed.doc.nodes.length,
      };
    },
  }),

  defineTool({
    name: 'viz_upsert_region',
    description: 'Creates or updates a labeled region container on the canvas.',
    inputSchema: z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      parentRegion: z.string().optional(),
      color: z.string().optional(),
      style: z.enum(['solid', 'dashed', 'glass']).optional(),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute(region) {
      useVizStore.getState().mutateDoc((doc) => {
        const exists = doc.regions.some((r) => r.id === region.id);
        return {
          ...doc,
          regions: exists
            ? doc.regions.map((r) => (r.id === region.id ? { ...r, ...region } : r))
            : [...doc.regions, region],
        };
      });
      return { ok: true, message: `Upserted region "${region.id}".` };
    },
  }),

  defineTool({
    name: 'viz_upsert_node',
    description: 'Creates or updates an architecture, wireframe, or freeform primitive node.',
    inputSchema: z.object({
      id: z.string().min(1),
      type: NodeTypeSchema.default('service'),
      label: z.string().min(1),
      subtitle: z.string().optional(),
      platform: z.string().optional(),
      region: z.string().optional(),
      wireframeSpec: WireframeSpecSchema.optional(),
      primitiveSpec: PrimitiveSpecSchema.optional(),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute(node) {
      useVizStore.getState().mutateDoc((doc) => {
        const exists = doc.nodes.some((n) => n.id === node.id);
        return {
          ...doc,
          nodes: exists
            ? doc.nodes.map((n) => (n.id === node.id ? { ...n, ...node } : n))
            : [...doc.nodes, node],
        };
      });
      return { ok: true, message: `Upserted node "${node.id}".` };
    },
  }),

  defineTool({
    name: 'viz_delete_elements',
    description: 'Deletes specified nodes, regions, or edges from the canvas.',
    inputSchema: z.object({
      nodeIds: z.array(z.string()).optional(),
      regionIds: z.array(z.string()).optional(),
      edgeIds: z.array(z.string()).optional(),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false, consequentialHint: true },
    async execute({ nodeIds = [], regionIds = [], edgeIds = [] }) {
      const nodeSet = new Set(nodeIds);
      const regionSet = new Set(regionIds);
      const edgeSet = new Set(edgeIds);
      useVizStore.getState().mutateDoc((doc) => ({
        ...doc,
        regions: doc.regions.filter((r) => !regionSet.has(r.id)),
        nodes: doc.nodes
          .filter((n) => !nodeSet.has(n.id))
          .map((n) => (n.region && regionSet.has(n.region) ? { ...n, region: undefined } : n)),
        edges: doc.edges.filter(
          (e) => !edgeSet.has(e.id) && !nodeSet.has(e.from) && !nodeSet.has(e.to)
        ),
      }));
      return {
        ok: true,
        message: `Deleted ${nodeIds.length} nodes, ${regionIds.length} regions, ${edgeIds.length} edges.`,
      };
    },
  }),

  defineTool({
    name: 'viz_connect_nodes',
    description: 'Creates or updates a directed edge connecting two nodes.',
    inputSchema: z.object({
      id: z.string().optional(),
      from: z.string().min(1),
      to: z.string().min(1),
      label: z.string().optional(),
      protocol: z.string().optional(),
      direction: z.enum(['forward', 'bidirectional', 'none']).optional().default('forward'),
      style: z.enum(['solid', 'dashed', 'dotted']).optional().default('solid'),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute(input) {
      const edgeId = input.id ?? `e-${input.from}-${input.to}`;
      useVizStore.getState().mutateDoc((doc) => {
        const exists = doc.edges.some((e) => e.id === edgeId);
        const nextEdge = { ...input, id: edgeId };
        return {
          ...doc,
          edges: exists
            ? doc.edges.map((e) => (e.id === edgeId ? nextEdge : e))
            : [...doc.edges, nextEdge],
        };
      });
      return { ok: true, message: `Connected "${input.from}" to "${input.to}" (${edgeId}).` };
    },
  }),

  defineTool({
    name: 'viz_set_card',
    description: 'Attaches or updates a Markdown card on a node or region.',
    inputSchema: z.object({
      targetId: z.string().min(1),
      markdown: z.string(),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute({ targetId, markdown }) {
      useVizStore.getState().updateCard(targetId, markdown);
      return { ok: true, message: `Updated card for "${targetId}".` };
    },
  }),

  defineTool({
    name: 'viz_upsert_tour_step',
    description: 'Adds or updates a walkthrough camera step on the overview tour or a specific Flow.',
    inputSchema: z.object({
      id: z.string().min(1),
      flowId: z.string().optional(),
      title: z.string().min(1),
      target: z.array(z.string().min(1)).min(1),
      highlightEdges: z.array(z.string()).optional(),
      openCard: z.string().optional(),
      effect: z.enum(['none', 'spotlight', 'pulse', 'dim-others']).optional().default('spotlight'),
      edgeAnimation: z.enum(['none', 'packet', 'pulse', 'dash-flow']).optional().default('packet'),
      transitionMs: z.number().int().min(0).max(10000).optional().default(800),
      narration: z.string().default(''),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute({ flowId, ...step }) {
      useVizStore.getState().addTourStep(step, flowId ?? null);
      return {
        ok: true,
        message: flowId
          ? `Upserted tour step "${step.id}" on flow "${flowId}".`
          : `Upserted tour step "${step.id}".`,
      };
    },
  }),

  defineTool({
    name: 'viz_upsert_flow',
    description: 'Creates or updates a named workflow Flow on the shared architecture canvas.',
    inputSchema: z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      description: z.string().optional(),
      color: z.string().optional(),
      displayMode: z.enum(['isolate', 'dim-others']).optional().default('isolate'),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute(flow) {
      useVizStore.getState().upsertFlow(flow);
      return { ok: true, message: `Upserted flow "${flow.id}".` };
    },
  }),

  defineTool({
    name: 'viz_assign_flows',
    description: 'Assigns one or more Flows to specified nodes, edges, or regions.',
    inputSchema: z.object({
      flowIds: z.array(z.string().min(1)),
      nodeIds: z.array(z.string()).optional().default([]),
      edgeIds: z.array(z.string()).optional().default([]),
      regionIds: z.array(z.string()).optional().default([]),
      mode: z.enum(['add', 'replace', 'remove']).optional().default('add'),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute({ flowIds, nodeIds, edgeIds, regionIds, mode }) {
      const nSet = new Set(nodeIds);
      const eSet = new Set(edgeIds);
      const rSet = new Set(regionIds);
      const updateList = (current?: string[]) => {
        if (mode === 'replace') return [...flowIds];
        const next = new Set(current ?? []);
        for (const f of flowIds) {
          if (mode === 'remove') next.delete(f);
          else next.add(f);
        }
        return Array.from(next);
      };

      useVizStore.getState().mutateDoc((doc) => ({
        ...doc,
        nodes: doc.nodes.map((n) => (nSet.has(n.id) ? { ...n, flows: updateList(n.flows) } : n)),
        edges: doc.edges.map((e) => (eSet.has(e.id) ? { ...e, flows: updateList(e.flows) } : e)),
        regions: doc.regions.map((r) =>
          rSet.has(r.id) ? { ...r, flows: updateList(r.flows) } : r
        ),
      }));
      return { ok: true, message: `Updated flow membership (${mode}) for ${flowIds.join(', ')}.` };
    },
  }),

  defineTool({
    name: 'viz_set_active_flows',
    description: 'Toggles which Flows are currently displayed on the canvas (empty array shows full architecture).',
    inputSchema: z.object({
      flowIds: z.array(z.string()),
      displayMode: z.enum(['isolate', 'dim-others']).optional(),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute({ flowIds, displayMode }) {
      const store = useVizStore.getState();
      store.setActiveFlowIds(flowIds);
      if (displayMode) store.setFlowDisplayMode(displayMode);
      return {
        ok: true,
        message:
          flowIds.length === 0
            ? 'Showing full architecture.'
            : `Active flows set to: ${flowIds.join(', ')}.`,
      };
    },
  }),

  defineTool({
    name: 'viz_auto_layout',
    description: 'Runs ELKjs auto-layout in the Web Worker and clears manual position overrides.',
    inputSchema: z.object({
      direction: z.enum(['RIGHT', 'DOWN', 'LEFT', 'UP']).optional(),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute({ direction }) {
      if (direction) {
        useVizStore.getState().mutateDoc((doc) => ({
          ...doc,
          meta: {
            ...doc.meta,
            layout: { ...doc.meta.layout, direction },
          },
        }));
      }
      await useVizStore.getState().runAutoLayout();
      return { ok: true, message: 'Auto-layout complete.' };
    },
  }),

  defineTool({
    name: 'viz_focus_target',
    description: 'Smoothly pans and zooms the canvas camera to frame specific node or region IDs.',
    inputSchema: z.object({
      target: z.array(z.string().min(1)).min(1),
      padding: z.number().min(0).max(1).optional().default(0.24),
      transitionMs: z.number().int().min(0).max(5000).optional().default(600),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute({ target, padding, transitionMs }) {
      useVizStore.getState().requestCameraFocus(target, padding, transitionMs);
      return { ok: true, message: `Focused camera on ${target.join(', ')}.` };
    },
  }),

  defineTool({
    name: 'viz_control_tour',
    description: 'Controls interactive walkthrough playback (play, pause, next, prev, goto, exit) for the overview or a specific Flow.',
    inputSchema: z.object({
      action: z.enum(['play', 'pause', 'next', 'prev', 'goto', 'exit']),
      stepIndex: z.number().int().min(0).optional(),
      flowId: z.string().nullable().optional(),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false },
    async execute({ action, stepIndex, flowId }) {
      const store = useVizStore.getState();
      if (action === 'play') {
        store.startTour(stepIndex ?? store.activeStepIndex, flowId);
        if (!useVizStore.getState().tourPlaying) store.toggleTourPlaying();
      } else if (action === 'pause') {
        if (store.tourPlaying) store.toggleTourPlaying();
      } else if (action === 'next') {
        if (!store.tourActive) store.startTour(0, flowId);
        else store.nextStep();
      } else if (action === 'prev') {
        store.prevStep();
      } else if (action === 'goto') {
        if (flowId !== undefined) store.startTour(stepIndex ?? 0, flowId);
        else store.goToStep(stepIndex ?? 0);
      } else if (action === 'exit') {
        store.stopTour();
      }
      return { ok: true, message: `Tour action "${action}" applied.` };
    },
  }),

  defineTool({
    name: 'viz_clear_canvas',
    description: 'Resets the active canvas to a blank paper document.',
    inputSchema: z.object({
      title: z.string().optional().default('Untitled Architecture'),
    }),
    outputSchema: OkStatusSchema,
    annotations: { readOnlyHint: false, consequentialHint: true },
    async execute({ title }) {
      const blank: VizDocument = {
        version: '0.2',
        meta: {
          title,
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
      useVizStore.getState().stopTour();
      useVizStore.getState().setActiveFlowIds([]);
      useVizStore.getState().mutateDoc(() => blank);
      return { ok: true, message: `Cleared canvas ("${title}").` };
    },
  }),
];

export async function invokeVizTool(
  toolName: string,
  rawInput: unknown,
  signal?: AbortSignal
): Promise<unknown> {
  const tool = VIZ_WEBMCP_TOOLS.find((t) => t.name === toolName);
  if (!tool) {
    throw new Error(`Unknown viz.gup.io tool: ${toolName}`);
  }

  const startedAt = performance.now();
  const store = useVizStore.getState();
  store.setActiveAgentTool(toolName);

  try {
    const parsedInput = tool.inputSchema.parse(rawInput ?? {});
    const output = await tool.execute(parsedInput, signal);
    const durationMs = Math.round(performance.now() - startedAt);
    useVizStore.getState().appendToolLog({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      toolName,
      input: parsedInput,
      output,
      ok: true,
      durationMs,
      timestamp: Date.now(),
    });
    return output;
  } catch (err) {
    const durationMs = Math.round(performance.now() - startedAt);
    const errorMessage = err instanceof Error ? err.message : 'Tool execution error';
    useVizStore.getState().appendToolLog({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      toolName,
      input: rawInput,
      output: { ok: false, error: errorMessage },
      ok: false,
      durationMs,
      timestamp: Date.now(),
    });
    throw err;
  } finally {
    useVizStore.getState().setActiveAgentTool(null);
  }
}
