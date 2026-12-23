import { useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import { useVizStore } from '@/core/store';
import { invokeVizTool, VIZ_WEBMCP_TOOLS } from '@/webmcp/registry';
import type { WebMcpRegistrationStatus } from '@/webmcp/adapter';

const EXAMPLE_INPUTS: Record<string, string> = {
  viz_get_skill: '{\n  "topic": "all"\n}',
  viz_get_document: '{\n  "includeLayout": false\n}',
  viz_get_markdown: '{}',
  viz_load_markdown:
    '{\n  "markdown": "---\\nviz: \\"0.1\\"\\ntitle: \\"Agent Demo\\"\\n---\\n\\n```viz-graph\\nnodes:\\n  - id: app\\n    type: wireframe\\n    label: \\"App\\"\\n  - id: api\\n    type: service\\n    label: \\"API\\"\\nedges:\\n  - from: app\\n    to: api\\n    label: \\"HTTPS\\"\\n```"\n}',
  viz_upsert_region: '{\n  "id": "analytics",\n  "label": "Analytics Pipeline",\n  "color": "#0F766E"\n}',
  viz_upsert_node:
    '{\n  "id": "cache",\n  "type": "database",\n  "label": "Edge Cache",\n  "platform": "Cloudflare KV",\n  "region": "orchestration"\n}',
  viz_delete_elements: '{\n  "nodeIds": ["cache"]\n}',
  viz_connect_nodes:
    '{\n  "from": "worker",\n  "to": "cache",\n  "label": "Lookup",\n  "protocol": "KV"\n}',
  viz_set_card:
    '{\n  "targetId": "worker",\n  "markdown": "### Ingest Worker\\nValidates payloads and strips PII at the edge."\n}',
  viz_upsert_tour_step:
    '{\n  "id": "step-cache",\n  "flowId": "ticket-ingest",\n  "title": "Edge Cache Lookup",\n  "target": ["worker", "cache"],\n  "narration": "Hot responses are served directly from Cloudflare KV."\n}',
  viz_upsert_flow:
    '{\n  "id": "billing-sync",\n  "label": "Billing Sync",\n  "color": "#0F766E"\n}',
  viz_assign_flows:
    '{\n  "flowIds": ["ticket-ingest"],\n  "nodeIds": ["worker", "triage"],\n  "mode": "add"\n}',
  viz_set_active_flows:
    '{\n  "flowIds": ["p0-escalation"],\n  "displayMode": "isolate"\n}',
  viz_auto_layout: '{\n  "direction": "RIGHT"\n}',
  viz_focus_target: '{\n  "target": ["portal", "worker"]\n}',
  viz_control_tour: '{\n  "action": "play",\n  "stepIndex": 0\n}',
  viz_clear_canvas: '{\n  "title": "Fresh Canvas"\n}',
};

interface ToolConsoleProps {
  mcpStatus: WebMcpRegistrationStatus;
}

export function ToolConsole({ mcpStatus }: ToolConsoleProps) {
  const [selectedToolName, setSelectedToolName] = useState<string>(
    VIZ_WEBMCP_TOOLS[4]?.name ?? 'viz_upsert_node'
  );
  const [inputText, setInputText] = useState<string>(
    EXAMPLE_INPUTS['viz_upsert_node'] ?? '{}'
  );
  const [runError, setRunError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const toolLogs = useVizStore((s) => s.toolLogs);
  const clearToolLogs = useVizStore((s) => s.clearToolLogs);

  const selectedTool = VIZ_WEBMCP_TOOLS.find((t) => t.name === selectedToolName);

  const handleSelectTool = (name: string) => {
    setSelectedToolName(name);
    setInputText(EXAMPLE_INPUTS[name] ?? '{}');
    setRunError(null);
  };

  const handleExecute = async () => {
    setRunError(null);
    let parsed: unknown;
    try {
      parsed = inputText.trim() ? JSON.parse(inputText) : {};
    } catch {
      setRunError('Input must be valid JSON.');
      return;
    }

    setIsRunning(true);
    try {
      await invokeVizTool(selectedToolName, parsed);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Tool call failed.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <section
      aria-label="WebMCP tool console"
      className="flex h-full min-h-0 flex-col bg-paper-card"
    >
      <div className="flex items-center justify-between border-b border-rule bg-paper-subtle/60 px-4 py-2 text-sm">
        <span className="font-medium text-ink">WebMCP tools</span>
        <span className="font-mono text-xs text-ink-muted">
          {mcpStatus.supported
            ? `${mcpStatus.surface} (${mcpStatus.toolCount})`
            : `Local playground (${VIZ_WEBMCP_TOOLS.length})`}
        </span>
      </div>

      <div className="space-y-3 border-b border-rule p-4 text-sm">
        <div>
          <label
            htmlFor="webmcp-tool-select"
            className="mb-1 block text-xs font-medium text-ink-muted"
          >
            Tool
          </label>
          <select
            id="webmcp-tool-select"
            value={selectedToolName}
            onChange={(e) => handleSelectTool(e.target.value)}
            className="w-full rounded-md border border-rule-strong bg-paper px-2.5 py-1.5 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
          >
            {VIZ_WEBMCP_TOOLS.map((tool) => (
              <option key={tool.name} value={tool.name}>
                {tool.name}
                {tool.annotations.readOnlyHint ? ' (read-only)' : ''}
                {tool.annotations.consequentialHint ? ' (destructive)' : ''}
              </option>
            ))}
          </select>
        </div>

        {selectedTool && (
          <p className="text-xs leading-relaxed text-ink-muted">
            {selectedTool.description}
          </p>
        )}

        <div>
          <label
            htmlFor="webmcp-input-json"
            className="mb-1 block text-xs font-medium text-ink-muted"
          >
            Arguments (JSON)
          </label>
          <textarea
            id="webmcp-input-json"
            rows={5}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            spellCheck={false}
            className="w-full resize-y rounded-md border border-rule-strong bg-paper p-2.5 font-mono text-xs leading-relaxed text-ink focus:border-cobalt focus:outline-none"
          />
        </div>

        {runError && (
          <p role="alert" className="font-mono text-xs text-red-700">
            {runError}
          </p>
        )}

        <button
          type="button"
          onClick={() => void handleExecute()}
          disabled={isRunning}
          className="inline-flex items-center gap-1.5 rounded-md bg-cobalt px-3 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-cobalt-hover disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" strokeWidth={2} />
          Run tool
        </button>
      </div>

      {/* Live invocation log */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-rule bg-paper-subtle/40 px-4 py-1.5 text-xs text-ink-muted">
          <span className="font-medium text-ink">Execution log</span>
          {toolLogs.length > 0 && (
            <button
              type="button"
              onClick={clearToolLogs}
              className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.75} />
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-rule p-3 text-xs">
          {toolLogs.length === 0 ? (
            <p className="p-2 text-ink-muted">
              No tool calls yet. Run a tool above or connect a WebMCP browser agent.
            </p>
          ) : (
            toolLogs.map((entry) => (
              <div key={entry.id} className="space-y-1 py-2.5 first:pt-1">
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className={entry.ok ? 'font-medium text-ink' : 'font-medium text-red-700'}>
                    {entry.toolName}
                  </span>
                  <span className="text-ink-muted tabular-nums">{entry.durationMs}ms</span>
                </div>
                <pre className="overflow-x-auto rounded bg-paper-subtle p-2 font-mono text-[11px] leading-relaxed text-ink-muted">
                  {JSON.stringify(entry.output, null, 2)}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
