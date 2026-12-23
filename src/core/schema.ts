import { z } from 'zod';

export const NodeTypeSchema = z.enum([
  'service',
  'platform',
  'database',
  'agent',
  'wireframe',
  'primitive',
  'note',
  'actor',
]);

export const WireframeSpecSchema = z.object({
  preset: z.enum(['browser', 'mobile', 'dashboard', 'form', 'chat']),
  elements: z.array(z.string()).optional(),
});

export const PrimitiveSpecSchema = z.object({
  kind: z.enum(['rect', 'rounded', 'ellipse', 'diamond', 'text', 'sticky', 'divider']),
  fill: z.string().optional(),
  stroke: z.string().optional(),
  strokeStyle: z.enum(['solid', 'dashed', 'dotted']).optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
});

export const VizRegionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  parentRegion: z.string().optional(),
  color: z.string().optional(),
  style: z.enum(['solid', 'dashed', 'glass']).optional(),
  flows: z.array(z.string().min(1)).optional(),
});

export const VizNodeSchema = z.object({
  id: z.string().min(1),
  type: NodeTypeSchema.default('service'),
  label: z.string().min(1),
  subtitle: z.string().optional(),
  platform: z.string().optional(),
  region: z.string().optional(),
  icon: z.string().optional(),
  tags: z.array(z.string()).optional(),
  flows: z.array(z.string().min(1)).optional(),
  wireframeSpec: WireframeSpecSchema.optional(),
  primitiveSpec: PrimitiveSpecSchema.optional(),
});

export const VizEdgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
  protocol: z.string().optional(),
  direction: z.enum(['forward', 'bidirectional', 'none']).default('forward'),
  style: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
  flows: z.array(z.string().min(1)).optional(),
});

export const VizCardSchema = z.object({
  targetId: z.string().min(1),
  markdown: z.string(),
  pinned: z.boolean().optional(),
});

export const VizTourStepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  target: z.array(z.string().min(1)).min(1),
  padding: z.number().min(0).max(1).optional(),
  zoom: z.number().positive().optional(),
  highlightEdges: z.array(z.string()).optional(),
  openCard: z.string().optional(),
  effect: z.enum(['none', 'spotlight', 'pulse', 'dim-others']).default('spotlight'),
  edgeAnimation: z.enum(['none', 'packet', 'pulse', 'dash-flow']).default('packet'),
  transitionMs: z.number().int().min(0).max(10000).default(800),
  autoAdvanceMs: z.number().int().min(500).max(60000).optional(),
  audioSrc: z.string().optional(),
  narration: z.string().default(''),
});

export const VizFlowSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
  color: z.string().optional(),
  displayMode: z.enum(['isolate', 'dim-others']).default('isolate'),
  tour: z.array(VizTourStepSchema).default([]),
});

const BoxOverrideSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
});

export const VizLayoutOverridesSchema = z.object({
  nodes: z.record(z.string(), BoxOverrideSchema).default({}),
  regions: z.record(z.string(), BoxOverrideSchema).default({}),
});

export const VizDocumentSchema = z.object({
  version: z.enum(['0.1', '0.2']).default('0.1'),
  meta: z.object({
    title: z.string().min(1),
    description: z.string().optional(),
    theme: z.enum(['paper', 'midnight', 'blueprint']).default('paper'),
    layout: z
      .object({
        engine: z.enum(['elk', 'manual']).default('elk'),
        direction: z.enum(['RIGHT', 'DOWN', 'LEFT', 'UP']).default('RIGHT'),
      })
      .default({ engine: 'elk', direction: 'RIGHT' }),
    voiceover: z
      .object({
        provider: z.enum(['web-speech', 'audio', 'off']).default('web-speech'),
        voice: z.string().optional(),
        rate: z.number().min(0.5).max(2).default(1),
      })
      .optional(),
  }),
  regions: z.array(VizRegionSchema).default([]),
  nodes: z.array(VizNodeSchema).default([]),
  edges: z.array(VizEdgeSchema).default([]),
  flows: z.array(VizFlowSchema).default([]),
  cards: z.record(z.string(), VizCardSchema).default({}),
  tour: z.array(VizTourStepSchema).default([]),
  layoutOverrides: VizLayoutOverridesSchema.default({ nodes: {}, regions: {} }),
});

export type VizDocument = z.infer<typeof VizDocumentSchema>;
export type VizRegion = z.infer<typeof VizRegionSchema>;
export type VizNode = z.infer<typeof VizNodeSchema>;
export type VizEdge = z.infer<typeof VizEdgeSchema>;
export type VizCard = z.infer<typeof VizCardSchema>;
export type VizTourStep = z.infer<typeof VizTourStepSchema>;
export type VizFlow = z.infer<typeof VizFlowSchema>;
