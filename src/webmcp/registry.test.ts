import { describe, expect, it } from 'vitest';
import { invokeVizTool, VIZ_WEBMCP_TOOLS } from './registry';
import { useVizStore } from '@/core/store';

describe('WebMCP tool registry', () => {
  it('exposes all 17 tools with valid JSON Schema inputSchema and outputSchema', () => {
    expect(VIZ_WEBMCP_TOOLS).toHaveLength(17);
    for (const tool of VIZ_WEBMCP_TOOLS) {
      expect(tool.name.startsWith('viz_')).toBe(true);
      expect(tool.inputJsonSchema).toHaveProperty('type', 'object');
      expect(tool.outputJsonSchema).toHaveProperty('type', 'object');
    }
  });

  it('serves the canonical SKILL.md guide over WebMCP via viz_get_skill', async () => {
    const res = (await invokeVizTool('viz_get_skill', { topic: 'all' })) as {
      ok: boolean;
      skillUrl: string;
      markdown: string;
    };
    expect(res.ok).toBe(true);
    expect(res.skillUrl).toBe('https://viz.gup.io/SKILL.md');
    expect(res.markdown).toContain('name: viz-gup');
    expect(res.markdown).toContain('## tour:<flow-id>');

    const formatSlice = (await invokeVizTool('viz_get_skill', { topic: 'format' })) as {
      ok: boolean;
      markdown: string;
    };
    expect(formatSlice.ok).toBe(true);
    expect(formatSlice.markdown).toContain('The `.viz.md` v0.2 Format Specification');
  });

  it('allows an agent to build a diagram, assign multi-flow membership, and author per-flow tours', async () => {
    await invokeVizTool('viz_clear_canvas', { title: 'Agent Built Flow' });
    await invokeVizTool('viz_upsert_region', { id: 'cloud', label: 'Cloud Edge' });
    await invokeVizTool('viz_upsert_flow', { id: 'ingest', label: 'Ingest Flow', color: '#1D4ED8' });
    await invokeVizTool('viz_upsert_node', {
      id: 'web',
      type: 'wireframe',
      label: 'Web App',
      wireframeSpec: { preset: 'browser' },
    });
    await invokeVizTool('viz_upsert_node', {
      id: 'api',
      type: 'service',
      label: 'Edge API',
      region: 'cloud',
      platform: 'Cloudflare',
    });
    await invokeVizTool('viz_connect_nodes', {
      id: 'e-web-api',
      from: 'web',
      to: 'api',
      label: 'GET /status',
      protocol: 'HTTPS',
    });
    await invokeVizTool('viz_assign_flows', {
      flowIds: ['ingest'],
      nodeIds: ['web', 'api'],
      edgeIds: ['e-web-api'],
    });
    await invokeVizTool('viz_set_card', {
      targetId: 'api',
      markdown: '### Edge API\nHandles incoming requests.',
    });
    await invokeVizTool('viz_upsert_tour_step', {
      id: 'step-1',
      flowId: 'ingest',
      title: 'Request Flow',
      target: ['web', 'api'],
      highlightEdges: ['e-web-api'],
      openCard: 'api',
      narration: 'The web app calls the edge API.',
    });
    await invokeVizTool('viz_set_active_flows', {
      flowIds: ['ingest'],
      displayMode: 'isolate',
    });

    const mdRes = (await invokeVizTool('viz_get_markdown', {})) as {
      ok: boolean;
      markdown: string;
    };
    expect(mdRes.ok).toBe(true);
    expect(mdRes.markdown).toContain('Agent Built Flow');
    expect(mdRes.markdown).toContain('## card:api');
    expect(mdRes.markdown).toContain('## tour:ingest');
    expect(mdRes.markdown).toContain('### step:step-1');

    const { doc, activeFlowIds, toolLogs } = useVizStore.getState();
    expect(doc.nodes).toHaveLength(2);
    expect(doc.flows).toHaveLength(1);
    expect(doc.flows[0]?.tour).toHaveLength(1);
    expect(activeFlowIds).toEqual(['ingest']);
    expect(toolLogs.length).toBeGreaterThanOrEqual(9);
  });
});
