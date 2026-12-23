import { describe, expect, it } from 'vitest';
import { VizDocumentSchema } from './schema';

describe('VizDocumentSchema', () => {
  it('validates a complete paper-themed architecture walkthrough with wireframes and primitives', () => {
    const parsed = VizDocumentSchema.parse({
      meta: {
        title: 'AI Support Triage Architecture',
      },
      regions: [
        { id: 'client', label: 'Customer Touchpoints', color: '#1D4ED8' },
        { id: 'edge', label: 'Cloudflare Edge', color: '#0F766E' },
      ],
      nodes: [
        {
          id: 'portal',
          type: 'wireframe',
          label: 'Support Portal',
          region: 'client',
          wireframeSpec: { preset: 'browser', elements: ['Ticket Form', 'Upload'] },
        },
        {
          id: 'callout',
          type: 'primitive',
          label: 'PII stripped here',
          primitiveSpec: { kind: 'sticky', fill: '#FEF3C7' },
        },
        {
          id: 'worker',
          type: 'service',
          label: 'Ingest Worker',
          platform: 'Cloudflare Workers',
          region: 'edge',
        },
      ],
      edges: [
        {
          id: 'e1',
          from: 'portal',
          to: 'worker',
          label: 'POST /ticket',
          protocol: 'HTTPS',
        },
      ],
      cards: {
        portal: {
          targetId: 'portal',
          markdown: '### Support Portal\nCollects structured bug reports.',
        },
      },
      tour: [
        {
          id: 'step-1',
          title: 'Edge Ingestion',
          target: ['portal', 'worker'],
          highlightEdges: ['e1'],
          openCard: 'portal',
          narration: 'Requests arrive at the Cloudflare Worker over HTTPS.',
        },
      ],
    });

    expect(parsed.version).toBe('0.1');
    expect(parsed.meta.theme).toBe('paper');
    expect(parsed.meta.layout.engine).toBe('elk');
    expect(parsed.nodes).toHaveLength(3);
    expect(parsed.tour[0]?.effect).toBe('spotlight');
    expect(parsed.tour[0]?.edgeAnimation).toBe('packet');
  });

  it('rejects a tour step with no target IDs', () => {
    const result = VizDocumentSchema.safeParse({
      meta: { title: 'Invalid Tour' },
      tour: [
        {
          id: 'empty-step',
          title: 'Broken Step',
          target: [],
          narration: 'No camera target.',
        },
      ],
    });

    expect(result.success).toBe(false);
  });
});
