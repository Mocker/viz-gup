import { describe, expect, it } from 'vitest';
import { invokeVizTool, VIZ_WEBMCP_TOOLS } from './registry';
import { useVizStore } from '@/core/store';

describe('WebMCP tool registry', () => {
  it('exposes all 13 tools with valid JSON Schema inputSchema and outputSchema', () => {
    expect(VIZ_WEBMCP_TOOLS).toHaveLength(13);
    for (const tool of VIZ_WEBMCP_TOOLS) {
      expect(tool.name.startsWith('viz_')).toBe(true);
      expect(tool.inputJsonSchema).toHaveProperty('type', 'object');
      expect(tool.outputJsonSchema).toHaveProperty('type', 'object');
    }
  });

  it('allows an agent to build a diagram, attach a card, and author a tour step end-to-end', async () => {
    await invokeVizTool('viz_clear_canvas', { title: 'Agent Built Flow' });
    await invokeVizTool('viz_upsert_region', { id: 'cloud', label: 'Cloud Edge' });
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
    await invokeVizTool('viz_set_card', {
      targetId: 'api',
      markdown: '### Edge API\nHandles incoming requests.',
    });
    await invokeVizTool('viz_upsert_tour_step', {
      id: 'step-1',
      title: 'Request Flow',
      target: ['web', 'api'],
      highlightEdges: ['e-web-api'],
      openCard: 'api',
      narration: 'The web app calls the edge API.',
    });

    const mdRes = (await invokeVizTool('viz_get_markdown', {})) as {
      ok: boolean;
      markdown: string;
    };
    expect(mdRes.ok).toBe(true);
    expect(mdRes.markdown).toContain('Agent Built Flow');
    expect(mdRes.markdown).toContain('## card:api');
    expect(mdRes.markdown).toContain('### step:step-1');

    const { doc, toolLogs } = useVizStore.getState();
    expect(doc.nodes).toHaveLength(2);
    expect(doc.edges).toHaveLength(1);
    expect(doc.tour).toHaveLength(1);
    expect(toolLogs.length).toBeGreaterThanOrEqual(7);
  });
});
