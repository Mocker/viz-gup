import { dump } from 'js-yaml';
import type { VizDocument, VizEdge, VizFlow, VizNode, VizRegion, VizTourStep } from './schema';

function dumpYaml(obj: unknown): string {
  return dump(obj, {
    indent: 2,
    lineWidth: 100,
    noRefs: true,
    sortKeys: false,
  }).trimEnd();
}

function cleanFlow(flow: VizFlow): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: flow.id,
    label: flow.label,
  };
  if (flow.description) out.description = flow.description;
  if (flow.color) out.color = flow.color;
  if (flow.displayMode && flow.displayMode !== 'isolate') {
    out.displayMode = flow.displayMode;
  }
  return out;
}

function cleanRegion(region: VizRegion): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: region.id,
    label: region.label,
  };
  if (region.parentRegion) out.parentRegion = region.parentRegion;
  if (region.color) out.color = region.color;
  if (region.style) out.style = region.style;
  if (region.flows && region.flows.length > 0) out.flows = region.flows;
  return out;
}

function cleanNode(node: VizNode): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: node.id,
    type: node.type,
    label: node.label,
  };
  if (node.subtitle) out.subtitle = node.subtitle;
  if (node.region) out.region = node.region;
  if (node.platform) out.platform = node.platform;
  if (node.icon) out.icon = node.icon;
  if (node.tags && node.tags.length > 0) out.tags = node.tags;
  if (node.flows && node.flows.length > 0) out.flows = node.flows;
  if (node.wireframeSpec) out.wireframeSpec = node.wireframeSpec;
  if (node.primitiveSpec) out.primitiveSpec = node.primitiveSpec;
  return out;
}

function cleanEdge(edge: VizEdge): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: edge.id,
    from: edge.from,
    to: edge.to,
  };
  if (edge.label) out.label = edge.label;
  if (edge.protocol) out.protocol = edge.protocol;
  if (edge.direction && edge.direction !== 'forward') out.direction = edge.direction;
  if (edge.style && edge.style !== 'solid') out.style = edge.style;
  if (edge.flows && edge.flows.length > 0) out.flows = edge.flows;
  return out;
}

function cleanTourStep(step: VizTourStep): Record<string, unknown> {
  const out: Record<string, unknown> = {
    title: step.title,
    target: step.target,
  };
  if (step.padding !== undefined) out.padding = step.padding;
  if (step.zoom !== undefined) out.zoom = step.zoom;
  if (step.highlightEdges && step.highlightEdges.length > 0) {
    out.highlightEdges = step.highlightEdges;
  }
  if (step.openCard) out.openCard = step.openCard;
  if (step.effect && step.effect !== 'spotlight') out.effect = step.effect;
  if (step.edgeAnimation && step.edgeAnimation !== 'packet') {
    out.edgeAnimation = step.edgeAnimation;
  }
  if (step.transitionMs !== undefined && step.transitionMs !== 800) {
    out.transitionMs = step.transitionMs;
  }
  if (step.autoAdvanceMs !== undefined) out.autoAdvanceMs = step.autoAdvanceMs;
  if (step.audioSrc) out.audioSrc = step.audioSrc;
  return out;
}

function serializeTourSteps(heading: string, steps: VizTourStep[]): string {
  const stepBlocks = steps.map((step) => {
    const metaYaml = dumpYaml(cleanTourStep(step));
    const narration = step.narration.trim();
    return narration
      ? `### step:${step.id}\n\`\`\`yaml\n${metaYaml}\n\`\`\`\n${narration}`
      : `### step:${step.id}\n\`\`\`yaml\n${metaYaml}\n\`\`\``;
  });
  return `## ${heading}\n\n${stepBlocks.join('\n\n')}`;
}

export function serializeVizMarkdown(doc: VizDocument): string {
  const sections: string[] = [];

  // 1. YAML Frontmatter
  const frontmatter: Record<string, unknown> = {
    viz: doc.flows.length > 0 ? '0.2' : doc.version,
    title: doc.meta.title,
  };
  if (doc.meta.description) frontmatter.description = doc.meta.description;
  frontmatter.theme = doc.meta.theme;
  frontmatter.layout = {
    engine: doc.meta.layout.engine,
    direction: doc.meta.layout.direction,
  };
  if (doc.meta.voiceover) {
    frontmatter.voiceover = doc.meta.voiceover;
  }

  sections.push(`---\n${dumpYaml(frontmatter)}\n---`);
  sections.push(`# ${doc.meta.title}`);

  // 2. viz-graph block
  const graphPayload: Record<string, unknown> = {};
  if (doc.flows.length > 0) graphPayload.flows = doc.flows.map(cleanFlow);
  if (doc.regions.length > 0) graphPayload.regions = doc.regions.map(cleanRegion);
  if (doc.nodes.length > 0) graphPayload.nodes = doc.nodes.map(cleanNode);
  if (doc.edges.length > 0) graphPayload.edges = doc.edges.map(cleanEdge);

  sections.push(`\`\`\`viz-graph\n${dumpYaml(graphPayload)}\n\`\`\``);

  // 3. Card sections
  for (const id of Object.keys(doc.cards)) {
    const card = doc.cards[id];
    if (!card) continue;
    sections.push(`## card:${card.targetId}\n\n${card.markdown.trim()}`);
  }

  // 4. Overview tour section (if any)
  if (doc.tour.length > 0) {
    sections.push(serializeTourSteps('tour', doc.tour));
  }

  // 5. Per-flow tour sections (## tour:<flow-id>)
  for (const flow of doc.flows) {
    if (flow.tour.length > 0) {
      sections.push(serializeTourSteps(`tour:${flow.id}`, flow.tour));
    }
  }

  // 6. Optional viz-layout block (only when manual coordinates exist)
  const hasNodeOverrides = Object.keys(doc.layoutOverrides.nodes).length > 0;
  const hasRegionOverrides = Object.keys(doc.layoutOverrides.regions).length > 0;
  if (hasNodeOverrides || hasRegionOverrides) {
    const layoutPayload: Record<string, unknown> = {};
    if (hasNodeOverrides) {
      layoutPayload.nodes = Object.fromEntries(
        Object.entries(doc.layoutOverrides.nodes).map(([k, v]) => [
          k,
          {
            x: Math.round(v.x),
            y: Math.round(v.y),
            ...(v.width ? { width: Math.round(v.width) } : {}),
            ...(v.height ? { height: Math.round(v.height) } : {}),
          },
        ])
      );
    }
    if (hasRegionOverrides) {
      layoutPayload.regions = Object.fromEntries(
        Object.entries(doc.layoutOverrides.regions).map(([k, v]) => [
          k,
          {
            x: Math.round(v.x),
            y: Math.round(v.y),
            ...(v.width ? { width: Math.round(v.width) } : {}),
            ...(v.height ? { height: Math.round(v.height) } : {}),
          },
        ])
      );
    }
    sections.push(`\`\`\`viz-layout\n${dumpYaml(layoutPayload)}\n\`\`\``);
  }

  return `${sections.join('\n\n')}\n`;
}
