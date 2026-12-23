import { load as loadYaml } from 'js-yaml';
import { VizDocumentSchema, type VizDocument } from './schema';

export interface ParseDiagnostic {
  message: string;
  section?: string;
  line?: number;
}

export type ParseResult =
  | { ok: true; doc: VizDocument }
  | { ok: false; errors: ParseDiagnostic[] };

function countLinesBefore(source: string, index: number): number {
  let lines = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) lines += 1;
  }
  return lines;
}

function parseYamlSafe(
  raw: string,
  section: string,
  startLine: number,
  errors: ParseDiagnostic[]
): unknown {
  try {
    const loaded = loadYaml(raw);
    return loaded ?? {};
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid YAML syntax';
    errors.push({ message: msg, section, line: startLine });
    return null;
  }
}

function extractFencedBlock(
  source: string,
  lang: string
): { content: string; startLine: number; fullMatch: string } | null {
  const regex = new RegExp('```' + lang + '[ \\t]*\\r?\\n([\\s\\S]*?)```', 'm');
  const match = regex.exec(source);
  if (!match) return null;
  return {
    content: match[1] ?? '',
    startLine: countLinesBefore(source, match.index),
    fullMatch: match[0],
  };
}

function parseTourSteps(
  content: string,
  sectionLabel: string,
  errors: ParseDiagnostic[]
): Record<string, unknown>[] {
  const steps: Record<string, unknown>[] = [];
  const stepParts = content.split(/(?=^###\s+)/m);
  let stepIdx = 0;

  for (const stepPart of stepParts) {
    const stepHeader = /^###\s+([^\n]+)\n?([\s\S]*)$/.exec(stepPart.trim());
    if (!stepHeader) continue;
    const rawStepHeading = (stepHeader[1] ?? '').trim();
    const stepContent = (stepHeader[2] ?? '').trim();
    const stepId = rawStepHeading.startsWith('step:')
      ? rawStepHeading.slice('step:'.length).trim()
      : `step-${stepIdx + 1}`;
    stepIdx += 1;

    let stepMeta: Record<string, unknown> = {};
    let narration = stepContent;

    const yamlMatch = /^```ya?ml[ \t]*\n([\s\S]*?)```\s*/.exec(stepContent);
    if (yamlMatch) {
      const parsedStepYaml = parseYamlSafe(
        yamlMatch[1] ?? '',
        `${sectionLabel}:${stepId}`,
        1,
        errors
      );
      if (parsedStepYaml && typeof parsedStepYaml === 'object' && !Array.isArray(parsedStepYaml)) {
        stepMeta = parsedStepYaml as Record<string, unknown>;
      }
      narration = stepContent.slice(yamlMatch[0].length).trim();
    }

    const rawTarget = stepMeta.target;
    const target = Array.isArray(rawTarget)
      ? rawTarget
      : typeof rawTarget === 'string' && rawTarget.trim()
        ? [rawTarget.trim()]
        : [];

    steps.push({
      ...stepMeta,
      id: stepId,
      title:
        typeof stepMeta.title === 'string' && stepMeta.title.trim()
          ? stepMeta.title.trim()
          : stepId,
      target,
      narration,
    });
  }

  return steps;
}

export function parseVizMarkdown(markdown: string): ParseResult {
  const errors: ParseDiagnostic[] = [];
  const normalized = markdown.replace(/\r\n/g, '\n');

  // 1. Parse YAML frontmatter
  let frontmatter: Record<string, unknown> = {};
  let body = normalized;
  let bodyOffset = 0;

  const fmMatch = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
  if (fmMatch) {
    const parsedFm = parseYamlSafe(fmMatch[1] ?? '', 'frontmatter', 2, errors);
    if (parsedFm && typeof parsedFm === 'object' && !Array.isArray(parsedFm)) {
      frontmatter = parsedFm as Record<string, unknown>;
    }
    bodyOffset = fmMatch[0].length;
    body = normalized.slice(bodyOffset);
  }

  const h1Match = /^#\s+(.+)$/m.exec(body);
  const title =
    typeof frontmatter.title === 'string' && frontmatter.title.trim().length > 0
      ? frontmatter.title.trim()
      : h1Match?.[1]?.trim() || 'Untitled Visualization';

  // 2. Parse ```viz-graph block
  let regions: unknown[] = [];
  let nodes: unknown[] = [];
  let edges: unknown[] = [];
  let flows: Record<string, unknown>[] = [];

  const graphBlock = extractFencedBlock(body, 'viz-graph');
  if (graphBlock) {
    const graphData = parseYamlSafe(
      graphBlock.content,
      'viz-graph',
      countLinesBefore(normalized, bodyOffset) + graphBlock.startLine - 1,
      errors
    );
    if (graphData && typeof graphData === 'object' && !Array.isArray(graphData)) {
      const rec = graphData as Record<string, unknown>;
      if (Array.isArray(rec.regions)) regions = rec.regions;
      if (Array.isArray(rec.nodes)) nodes = rec.nodes;
      if (Array.isArray(rec.flows)) {
        flows = rec.flows
          .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
          .map((f) => ({ ...f, tour: Array.isArray(f.tour) ? f.tour : [] }));
      }
      if (Array.isArray(rec.edges)) {
        edges = rec.edges.map((edge, idx) => {
          if (edge && typeof edge === 'object' && !Array.isArray(edge)) {
            const e = edge as Record<string, unknown>;
            return {
              ...e,
              id: typeof e.id === 'string' && e.id.trim() ? e.id : `e-${idx + 1}`,
            };
          }
          return edge;
        });
      }
    }
  }

  // 3. Parse ```viz-layout block (optional spatial overrides)
  let layoutOverrides: unknown = { nodes: {}, regions: {} };
  const layoutBlock = extractFencedBlock(body, 'viz-layout');
  if (layoutBlock) {
    const parsedLayout = parseYamlSafe(
      layoutBlock.content,
      'viz-layout',
      countLinesBefore(normalized, bodyOffset) + layoutBlock.startLine - 1,
      errors
    );
    if (parsedLayout && typeof parsedLayout === 'object' && !Array.isArray(parsedLayout)) {
      const rec = parsedLayout as Record<string, unknown>;
      layoutOverrides = {
        nodes: rec.nodes && typeof rec.nodes === 'object' ? rec.nodes : {},
        regions: rec.regions && typeof rec.regions === 'object' ? rec.regions : {},
      };
    }
  }

  let sectionBody = body;
  if (graphBlock) sectionBody = sectionBody.replace(graphBlock.fullMatch, '');
  if (layoutBlock) sectionBody = sectionBody.replace(layoutBlock.fullMatch, '');

  // 4. Parse ## card:<id>, ## tour, and ## tour:<flow-id> sections
  const cards: Record<string, { targetId: string; markdown: string }> = {};
  const tour: Record<string, unknown>[] = [];
  const flowTourMap = new Map<string, Record<string, unknown>[]>();

  const h2Parts = sectionBody.split(/(?=^##\s+)/m);

  for (const part of h2Parts) {
    const headerMatch = /^##\s+([^\n]+)\n?([\s\S]*)$/.exec(part.trim());
    if (!headerMatch) continue;
    const heading = (headerMatch[1] ?? '').trim();
    const content = (headerMatch[2] ?? '').trim();

    if (heading.startsWith('card:')) {
      const targetId = heading.slice('card:'.length).trim();
      if (targetId) {
        cards[targetId] = {
          targetId,
          markdown: content,
        };
      }
    } else if (heading.toLowerCase() === 'tour') {
      tour.push(...parseTourSteps(content, 'tour', errors));
    } else if (heading.toLowerCase().startsWith('tour:')) {
      const flowId = heading.slice('tour:'.length).trim();
      if (flowId) {
        const parsedSteps = parseTourSteps(content, `tour:${flowId}`, errors);
        const existing = flowTourMap.get(flowId) ?? [];
        flowTourMap.set(flowId, [...existing, ...parsedSteps]);
      }
    }
  }

  // Attach parsed ## tour:<flow-id> steps onto matching flows (or auto-create flow stub)
  for (const [flowId, steps] of flowTourMap.entries()) {
    const existingFlow = flows.find((f) => f.id === flowId);
    if (existingFlow) {
      existingFlow.tour = steps;
    } else {
      flows.push({
        id: flowId,
        label: flowId,
        tour: steps,
      });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const candidate = {
    version:
      frontmatter.viz === '0.1' || frontmatter.viz === '0.2'
        ? frontmatter.viz
        : frontmatter.viz === undefined
          ? flows.length > 0
            ? '0.2'
            : '0.1'
          : frontmatter.viz,
    meta: {
      title,
      description:
        typeof frontmatter.description === 'string' ? frontmatter.description : undefined,
      theme: frontmatter.theme ?? 'paper',
      layout: frontmatter.layout ?? { engine: 'elk', direction: 'RIGHT' },
      voiceover: frontmatter.voiceover,
    },
    regions,
    nodes,
    edges,
    flows,
    cards,
    tour,
    layoutOverrides,
  };

  const validated = VizDocumentSchema.safeParse(candidate);
  if (!validated.success) {
    return {
      ok: false,
      errors: validated.error.issues.map((issue) => ({
        message: `${issue.path.join('.') || 'document'}: ${issue.message}`,
        section: String(issue.path[0] ?? 'document'),
      })),
    };
  }

  return { ok: true, doc: validated.data };
}
