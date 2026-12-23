import { useVizStore } from '@/core/store';
import { invokeVizTool, VIZ_WEBMCP_TOOLS, type WebMcpToolAnnotations } from './registry';

interface ModelContextToolRegistration {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations?: WebMcpToolAnnotations;
  execute: (input: unknown, context?: { signal?: AbortSignal }) => Promise<unknown>;
}

interface ModelContextLike extends EventTarget {
  registerTool: (
    tool: ModelContextToolRegistration,
    options?: { signal?: AbortSignal }
  ) => Promise<void> | void;
  waitForToolsUntil?: (promise: Promise<unknown>) => void;
}

export interface WebMcpRegistrationStatus {
  supported: boolean;
  surface: 'document.modelContext' | 'navigator.modelContext' | 'none';
  toolCount: number;
}

function getModelContext(): {
  ctx: ModelContextLike | null;
  surface: WebMcpRegistrationStatus['surface'];
} {
  if (typeof document !== 'undefined') {
    const docCtx = (document as Document & { modelContext?: ModelContextLike }).modelContext;
    if (docCtx && typeof docCtx.registerTool === 'function') {
      return { ctx: docCtx, surface: 'document.modelContext' };
    }
  }
  if (typeof navigator !== 'undefined') {
    const navCtx = (navigator as Navigator & { modelContext?: ModelContextLike }).modelContext;
    if (navCtx && typeof navCtx.registerTool === 'function') {
      return { ctx: navCtx, surface: 'navigator.modelContext' };
    }
  }
  return { ctx: null, surface: 'none' };
}

export function registerWebMcpTools(signal: AbortSignal): WebMcpRegistrationStatus {
  const { ctx, surface } = getModelContext();
  if (!ctx) {
    return { supported: false, surface: 'none', toolCount: 0 };
  }

  const registrationPromise = Promise.allSettled(
    VIZ_WEBMCP_TOOLS.map((tool) =>
      Promise.resolve(
        ctx.registerTool(
          {
            name: tool.name,
            description: tool.description,
            inputSchema: tool.inputJsonSchema,
            outputSchema: tool.outputJsonSchema,
            annotations: tool.annotations,
            execute: async (input, execCtx) => {
              return invokeVizTool(tool.name, input, execCtx?.signal);
            },
          },
          { signal }
        )
      )
    )
  );

  // Chrome 160+: tell agents to wait until async tool registration settles
  ctx.waitForToolsUntil?.(registrationPromise);

  // Chrome 156+: listen for toolactivated / toolcancel on document.modelContext (with window fallback)
  const eventTarget: EventTarget =
    'ontoolactivated' in ctx ? ctx : typeof window !== 'undefined' ? window : ctx;

  const handleActivated = (event: Event) => {
    const toolName = (event as Event & { toolName?: string }).toolName;
    if (toolName) useVizStore.getState().setActiveAgentTool(toolName);
  };
  const handleCancel = () => {
    useVizStore.getState().setActiveAgentTool(null);
  };

  eventTarget.addEventListener('toolactivated', handleActivated, { signal });
  eventTarget.addEventListener('toolcancel', handleCancel, { signal });

  return {
    supported: true,
    surface,
    toolCount: VIZ_WEBMCP_TOOLS.length,
  };
}
