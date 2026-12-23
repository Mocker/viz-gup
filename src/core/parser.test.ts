import { describe, expect, it } from 'vitest';
import { parseVizMarkdown } from './parser';
import { serializeVizMarkdown } from './serializer';
import { VIZ_TEMPLATES } from './templates';

describe('.viz.md parser & serializer round-trip', () => {
  it('parses all built-in templates cleanly', () => {
    for (const template of VIZ_TEMPLATES) {
      const result = parseVizMarkdown(template.markdown);
      expect(result.ok, `Template ${template.id} failed to parse`).toBe(true);
    }
  });

  it('preserves regions, nodes, wireframes, primitives, edges, cards, tour, and layout overrides on round-trip', () => {
    const initial = parseVizMarkdown(VIZ_TEMPLATES[0]!.markdown);
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;

    const withLayout = {
      ...initial.doc,
      layoutOverrides: {
        nodes: {
          portal: { x: 120, y: 80 },
          worker: { x: 420, y: 120, width: 200, height: 96 },
        },
        regions: {},
      },
    };

    const serialized = serializeVizMarkdown(withLayout);
    expect(serialized).toContain('```viz-layout');

    const reparsed = parseVizMarkdown(serialized);
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;

    expect(reparsed.doc.meta.title).toBe(withLayout.meta.title);
    expect(reparsed.doc.regions).toEqual(withLayout.regions);
    expect(reparsed.doc.nodes).toEqual(withLayout.nodes);
    expect(reparsed.doc.edges).toEqual(withLayout.edges);
    expect(reparsed.doc.flows).toEqual(withLayout.flows);
    expect(reparsed.doc.flows.length).toBe(2);
    expect(reparsed.doc.flows[0]?.tour.length).toBe(2);
    expect(reparsed.doc.flows[1]?.tour.length).toBe(2);
    expect(reparsed.doc.cards).toEqual(withLayout.cards);
    expect(reparsed.doc.tour).toEqual(withLayout.tour);
    expect(reparsed.doc.layoutOverrides).toEqual(withLayout.layoutOverrides);
  });

  it('omits viz-layout block when no manual coordinates exist', () => {
    const initial = parseVizMarkdown(VIZ_TEMPLATES[2]!.markdown);
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;

    const serialized = serializeVizMarkdown(initial.doc);
    expect(serialized).not.toContain('```viz-layout');
  });

  it('returns actionable diagnostics for invalid YAML in viz-graph', () => {
    const broken = `---
viz: "0.1"
title: "Broken"
---

\`\`\`viz-graph
nodes:
  - id: a
    label: [unclosed
\`\`\`
`;
    const result = parseVizMarkdown(broken);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]?.section).toBe('viz-graph');
  });
});
