import type { LayoutResult } from './layout';
import { getDefaultNodeSize } from './layout';
import type { VizDocument, VizEdge, VizNode, VizRegion } from './schema';

export interface JsonCanvasNode {
  id: string;
  type: 'text' | 'group' | 'file' | 'link';
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  label?: string;
  color?: string;
}

export interface JsonCanvasEdge {
  id: string;
  fromNode: string;
  toNode: string;
  label?: string;
}

export interface JsonCanvasDocument {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
}

export function exportToJsonCanvas(doc: VizDocument, layout: LayoutResult): string {
  const nodes: JsonCanvasNode[] = [];
  const regionOffsets = new Map<string, { x: number; y: number }>();

  for (const region of doc.regions) {
    const box = layout.regions[region.id] ?? { x: 0, y: 0, width: 280, height: 180 };
    regionOffsets.set(region.id, { x: box.x, y: box.y });
    nodes.push({
      id: `region-${region.id}`,
      type: 'group',
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height),
      label: region.label,
      ...(region.color ? { color: region.color } : {}),
    });
  }

  for (const node of doc.nodes) {
    const defaults = getDefaultNodeSize(node);
    const box = layout.nodes[node.id] ?? {
      x: 0,
      y: 0,
      width: defaults.width,
      height: defaults.height,
    };
    const parentOffset = node.region ? regionOffsets.get(node.region) : undefined;
    const absX = box.x + (parentOffset?.x ?? 0);
    const absY = box.y + (parentOffset?.y ?? 0);
    const cardText = doc.cards[node.id]?.markdown;
    const header = node.platform ? `**${node.label}** (${node.platform})` : `**${node.label}**`;

    nodes.push({
      id: node.id,
      type: 'text',
      x: Math.round(absX),
      y: Math.round(absY),
      width: Math.round(box.width),
      height: Math.round(box.height),
      text: cardText ? `${header}\n\n${cardText}` : header,
    });
  }

  const edges: JsonCanvasEdge[] = doc.edges.map((edge) => ({
    id: edge.id,
    fromNode: edge.from,
    toNode: edge.to,
    ...(edge.label || edge.protocol
      ? { label: [edge.label, edge.protocol].filter(Boolean).join(' · ') }
      : {}),
  }));

  const canvas: JsonCanvasDocument = { nodes, edges };
  return JSON.stringify(canvas, null, 2);
}

export function importFromJsonCanvas(
  rawJson: string,
  title = 'Imported Canvas'
): { ok: true; doc: VizDocument } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<JsonCanvasDocument>;
    const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    const rawEdges = Array.isArray(parsed.edges) ? parsed.edges : [];

    const regions: VizRegion[] = [];
    const nodes: VizNode[] = [];
    const layoutNodes: VizDocument['layoutOverrides']['nodes'] = {};
    const layoutRegions: VizDocument['layoutOverrides']['regions'] = {};
    const cards: VizDocument['cards'] = {};

    for (const item of rawNodes) {
      if (!item || typeof item.id !== 'string') continue;
      if (item.type === 'group') {
        regions.push({
          id: item.id,
          label: item.label || item.id,
          color: typeof item.color === 'string' && item.color.startsWith('#') ? item.color : '#1D4ED8',
        });
        layoutRegions[item.id] = {
          x: Math.round(item.x ?? 0),
          y: Math.round(item.y ?? 0),
          width: Math.round(item.width ?? 280),
          height: Math.round(item.height ?? 180),
        };
      } else {
        const rawText = (item.text ?? item.label ?? item.id).trim();
        const firstLine = rawText.split('\n')[0]?.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim() || item.id;
        nodes.push({
          id: item.id,
          type: 'service',
          label: firstLine.slice(0, 64),
        });
        if (rawText.includes('\n')) {
          cards[item.id] = { targetId: item.id, markdown: rawText };
        }
        layoutNodes[item.id] = {
          x: Math.round(item.x ?? 0),
          y: Math.round(item.y ?? 0),
          width: Math.round(item.width ?? 200),
          height: Math.round(item.height ?? 88),
        };
      }
    }

    const edges: VizEdge[] = rawEdges
      .filter((e) => e && typeof e.fromNode === 'string' && typeof e.toNode === 'string')
      .map((e, idx) => ({
        id: typeof e.id === 'string' ? e.id : `e-${idx + 1}`,
        from: e.fromNode,
        to: e.toNode,
        label: e.label,
        direction: 'forward',
        style: 'solid',
      }));

    return {
      ok: true,
      doc: {
        version: '0.1',
        meta: {
          title,
          theme: 'paper',
          layout: { engine: 'elk', direction: 'RIGHT' },
        },
        regions,
        nodes,
        edges,
        flows: [],
        cards,
        tour: [],
        layoutOverrides: { nodes: layoutNodes, regions: layoutRegions },
      },
    };
  } catch {
    return { ok: false, error: 'Invalid JSON Canvas (.canvas) file.' };
  }
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportToSvg(doc: VizDocument, layout: LayoutResult): string {
  const regionOffsets = new Map<string, { x: number; y: number }>();
  const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];

  for (const r of doc.regions) {
    const b = layout.regions[r.id] ?? { x: 0, y: 0, width: 260, height: 180 };
    regionOffsets.set(r.id, { x: b.x, y: b.y });
    boxes.push(b);
  }

  const nodeAbsBoxes = new Map<string, { x: number; y: number; width: number; height: number }>();
  for (const n of doc.nodes) {
    const def = getDefaultNodeSize(n);
    const b = layout.nodes[n.id] ?? { x: 0, y: 0, width: def.width, height: def.height };
    const off = n.region ? regionOffsets.get(n.region) : undefined;
    const abs = {
      x: b.x + (off?.x ?? 0),
      y: b.y + (off?.y ?? 0),
      width: b.width,
      height: b.height,
    };
    nodeAbsBoxes.set(n.id, abs);
    boxes.push(abs);
  }

  const pad = 48;
  const minX = boxes.length ? Math.min(...boxes.map((b) => b.x)) - pad : 0;
  const minY = boxes.length ? Math.min(...boxes.map((b) => b.y)) - pad : 0;
  const maxX = boxes.length ? Math.max(...boxes.map((b) => b.x + b.width)) + pad : 800;
  const maxY = boxes.length ? Math.max(...boxes.map((b) => b.y + b.height)) + pad : 450;
  const width = Math.max(320, Math.round(maxX - minX));
  const height = Math.max(240, Math.round(maxY - minY));

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${Math.round(minX)} ${Math.round(minY)} ${width} ${height}" width="${width}" height="${height}">`
  );
  parts.push(`<rect x="${Math.round(minX)}" y="${Math.round(minY)}" width="${width}" height="${height}" fill="#FAF9F6" />`);

  // Regions
  for (const r of doc.regions) {
    const b = layout.regions[r.id] ?? { x: 0, y: 0, width: 260, height: 180 };
    const color = r.color ?? '#1D4ED8';
    parts.push(
      `<rect x="${Math.round(b.x)}" y="${Math.round(b.y)}" width="${Math.round(b.width)}" height="${Math.round(b.height)}" rx="12" fill="${color}" fill-opacity="0.06" stroke="${color}" stroke-opacity="0.45" stroke-width="1.5" />`
    );
    parts.push(
      `<text x="${Math.round(b.x + 14)}" y="${Math.round(b.y + 24)}" font-family="system-ui, sans-serif" font-size="13" font-weight="600" fill="${color}">${escapeXml(r.label)}</text>`
    );
  }

  // Edges
  for (const e of doc.edges) {
    const from = nodeAbsBoxes.get(e.from);
    const to = nodeAbsBoxes.get(e.to);
    if (!from || !to) continue;
    const x1 = Math.round(from.x + from.width);
    const y1 = Math.round(from.y + from.height / 2);
    const x2 = Math.round(to.x);
    const y2 = Math.round(to.y + to.height / 2);
    const mx = Math.round((x1 + x2) / 2);
    const my = Math.round((y1 + y2) / 2);
    const dash = e.style === 'dashed' ? ' stroke-dasharray="6 4"' : '';
    parts.push(
      `<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="#575652" stroke-width="1.5"${dash} />`
    );
    const label = [e.label, e.protocol].filter(Boolean).join(' · ');
    if (label) {
      parts.push(
        `<text x="${mx}" y="${my - 6}" text-anchor="middle" font-family="monospace" font-size="11" fill="#141413">${escapeXml(label)}</text>`
      );
    }
  }

  // Nodes
  for (const n of doc.nodes) {
    const b = nodeAbsBoxes.get(n.id);
    if (!b) continue;
    const fill = n.type === 'primitive' && n.primitiveSpec?.kind === 'sticky' ? '#FEF3C7' : '#FFFFFF';
    const stroke = n.type === 'wireframe' ? '#141413' : '#C9C4B8';
    parts.push(
      `<rect x="${Math.round(b.x)}" y="${Math.round(b.y)}" width="${Math.round(b.width)}" height="${Math.round(b.height)}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />`
    );
    parts.push(
      `<text x="${Math.round(b.x + 14)}" y="${Math.round(b.y + 32)}" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="#141413">${escapeXml(n.label)}</text>`
    );
    if (n.platform) {
      parts.push(
        `<text x="${Math.round(b.x + 14)}" y="${Math.round(b.y + 52)}" font-family="monospace" font-size="11" fill="#575652">${escapeXml(n.platform)}</text>`
      );
    }
  }

  parts.push('</svg>');
  return parts.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
