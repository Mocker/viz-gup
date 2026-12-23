import { describe, expect, it } from 'vitest';
import { exportToJsonCanvas, exportToSvg, importFromJsonCanvas } from './export';
import { parseVizMarkdown } from './parser';
import { VIZ_TEMPLATES } from './templates';

describe('JSON Canvas 1.0 and SVG export', () => {
  it('exports a VizDocument to valid JSON Canvas 1.0 and imports it back', () => {
    const parsed = parseVizMarkdown(VIZ_TEMPLATES[0]!.markdown);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const json = exportToJsonCanvas(parsed.doc, { nodes: {}, regions: {} });
    const imported = importFromJsonCanvas(json, 'Roundtrip Canvas');
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;

    expect(imported.doc.regions.length).toBe(parsed.doc.regions.length);
    expect(imported.doc.nodes.length).toBe(parsed.doc.nodes.length);
    expect(imported.doc.edges.length).toBe(parsed.doc.edges.length);
  });

  it('exports a crisp self-contained paper SVG snapshot', () => {
    const parsed = parseVizMarkdown(VIZ_TEMPLATES[0]!.markdown);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const svg = exportToSvg(parsed.doc, { nodes: {}, regions: {} });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('#FAF9F6');
    expect(svg).toContain('Support Portal');
    expect(svg).toContain('</svg>');
  });
});
