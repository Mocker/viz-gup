# Architecture & Technical Specification

> **Project**: `viz.gup.io` (`viz-gup`)  
> **Architecture**: Client-first Astro static site + React (`@xyflow/react`) interactive studio + `.viz.md` Markdown engine + WebMCP (`document.modelContext`) tool layer.

---

## 1. System Architecture

All core functionality in v1 executes **100% client-side in the browser**. No user diagrams, local files, or voiceover recordings are sent to a backend server.

```mermaid
flowchart TB
  subgraph Astro["Astro Static Shell (Cloudflare Pages)"]
    Landing["/ (Landing & Templates - 0 JS)"]
    Docs["/docs (.viz.md & WebMCP Spec - 0 JS)"]
    StudioPage["/studio (Editor Island - client:only)"]
    ViewPage["/view (Read-Only Player Island)"]
  end

  subgraph Core["Client-Side Core Engine (TypeScript)"]
    Parser["Markdown Engine\n(unified/remark + js-yaml + Zod)"]
    Store["Reactive Document Store\n(Zustand + zundo Undo/Redo)"]
    LayoutWorker["ELKjs Web Worker\n(Auto-layout & Routing)"]
    ToolRegistry["Unified Tool Registry\n(Zod -> JSON Schema)"]
  end

  subgraph UI["Interactive Presentation & Canvas Layer"]
    Canvas["@xyflow/react Infinite Canvas\n(Regions, Nodes, Wireframes, Animated Edges)"]
    Camera["Camera & Walkthrough Engine\n(Keyframes, Spotlight, Easing)"]
    Media["Card & Media Layer\n(Markdown Cards, Overlays, Web Speech / Audio)"]
    CodePane["Split Markdown Editor\n(CodeMirror 6 live sync)"]
  end

  subgraph IO["Browser APIs & External Bridges"]
    FS["File System Access API\n+ IndexedDB Fallback"]
    WebMCP["WebMCP API\n(document.modelContext)"]
    Console["In-App Tool Inspector\n& PostMessage Bridge"]
  end

  StudioPage --> Store
  ViewPage --> Store
  CodePane <--> Parser
  Parser <--> Store
  Store <--> LayoutWorker
  Store --> Canvas
  Store --> Camera
  Camera --> Canvas
  Camera --> Media
  FS <--> Parser
  ToolRegistry <--> Store
  ToolRegistry <--> Camera
  ToolRegistry <--> WebMCP
  ToolRegistry <--> Console
```

### Architectural Principles

1. **Markdown as Single Source of Truth**: The Zustand store holds a normalized `VizDocument` AST derived from `.viz.md`. Canvas edits update the store and debounce-serialize back to clean Markdown; Markdown edits parse, validate via Zod, and patch the store without losing camera focus.
2. **Separation of Semantics & Geometry**: Nodes, regions, edges, cards, and walkthrough steps are semantic. Pixel coordinates (`x`, `y`, `width`, `height`) are optional overrides isolated in a `viz-layout` block so human and AI edits remain clean and Git-diffable.
3. **Zero-Trust Rendering**: Any Markdown inside node cards, step narrations, or overlays is rendered through a strict sanitizer (`DOMPurify` or `rehype-sanitize`) to eliminate XSS when opening shared `.viz.md` files.

---

## 2. The `.viz.md` File Format Specification (v0.1)

A `.viz.md` file is a valid Markdown document that remains readable in GitHub, VS Code, or Obsidian even without `viz.gup.io`.

### 2.1 Document Structure

1. **YAML Frontmatter**: Document metadata, theme, layout defaults, and audio/TTS settings.
2. **`viz-graph` Fenced Block (YAML)**: Declares `regions` (containers/platforms), `nodes` (services, apps, wireframes, actors), and `edges` (connections with protocols/labels).
3. **Card Sections (`## card:<id>`)**: Standard Markdown sections attached to any node or region ID. Supports headings, lists, code blocks, links, badges, and wireframe previews.
4. **Tour Section (`## tour`)**: Ordered walkthrough steps (`### step:<id>`) with a YAML config block (camera target, zoom, active edges, effects, duration, audio) followed by Markdown narration/explanation text.
5. **Optional `viz-layout` Fenced Block (YAML)**: Auto-managed spatial overrides (`x`, `y`, `width`, `height`) written only when the user manually positions elements.

### 2.2 Complete `.viz.md` Example

````markdown
---
viz: "0.1"
title: "AI Support Triage Architecture"
description: "End-to-end walkthrough of how customer tickets flow across platforms."
theme: "paper"
layout:
  engine: "elk"
  direction: "RIGHT"
voiceover:
  provider: "web-speech"
  rate: 1.05
---

# AI Support Triage Architecture

```viz-graph
regions:
  - id: client-layer
    label: "Customer Touchpoints"
    color: "#3b82f6"
  - id: orchestration
    label: "Cloudflare Edge & AI"
    color: "#f59e0b"
  - id: systems
    label: "Core Platforms"
    color: "#10b981"

nodes:
  - id: web-app
    type: wireframe
    region: client-layer
    label: "Support Portal"
    platform: "Astro"
    icon: "globe"
  - id: api-gw
    type: service
    region: orchestration
    label: "Ingest Worker"
    platform: "Cloudflare Workers"
  - id: llm-router
    type: agent
    region: orchestration
    label: "Triage Agent"
    platform: "Gemini API"
  - id: zendesk
    type: platform
    region: systems
    label: "Ticketing"
    platform: "Zendesk"
  - id: slack
    type: platform
    region: systems
    label: "Escalations"
    platform: "Slack"

edges:
  - id: e1
    from: web-app
    to: api-gw
    label: "POST /ticket"
    protocol: "HTTPS"
  - id: e2
    from: api-gw
    to: llm-router
    label: "Classify & Enrich"
    protocol: "RPC"
  - id: e3
    from: llm-router
    to: zendesk
    label: "Create Ticket"
    protocol: "REST"
  - id: e4
    from: llm-router
    to: slack
    label: "P0 Alert"
    protocol: "Webhook"
    style: "dashed"
```

## card:web-app

### Customer Support Portal
Collects structured bug reports, screenshots, and session metadata.

- **Auth**: Passkey / OAuth2
- **Latency budget**: < 150ms TTFB

## card:llm-router

### Triage Agent
Classifies severity (`P0`–`P3`), extracts product area, and drafts an initial response.

```json
{ "severity": "P0", "route": ["zendesk", "slack"] }
```

## tour

### step:overview
```yaml
title: "System Overview"
target: ["client-layer", "orchestration", "systems"]
padding: 0.15
transitionMs: 900
effect: "none"
autoAdvanceMs: 6000
```
Welcome to the AI Support Triage architecture. In this walkthrough, we will follow a customer request from submission to automated routing across Zendesk and Slack.

### step:ingest
```yaml
title: "1. Edge Ingestion"
target: ["web-app", "api-gw"]
highlightEdges: ["e1"]
openCard: "web-app"
effect: "spotlight"
edgeAnimation: "packet"
transitionMs: 800
```
When a user submits a ticket in the Support Portal, the request hits our Cloudflare Ingest Worker over HTTPS, validating the payload and stripping PII before forwarding.

### step:routing
```yaml
title: "2. AI Classification & Fan-Out"
target: ["llm-router", "zendesk", "slack"]
highlightEdges: ["e2", "e3", "e4"]
openCard: "llm-router"
effect: "spotlight"
edgeAnimation: "pulse"
transitionMs: 1000
```
The Triage Agent classifies urgency in real time. All tickets are logged in Zendesk, while critical P0 incidents simultaneously trigger a Slack escalation webhook.

```viz-layout
# Optional manual position overrides (auto-generated when dragging nodes)
nodes:
  web-app: { x: 40, y: 120 }
```
````

### 2.3 Core TypeScript / Zod Data Model

```ts
export type NodeType =
  | 'service'
  | 'platform'
  | 'database'
  | 'agent'
  | 'wireframe'
  | 'primitive'
  | 'note'
  | 'actor';

export interface VizRegion {
  id: string;
  label: string;
  parentRegion?: string;
  color?: string;
  style?: 'solid' | 'dashed' | 'glass';
}

export interface VizNode {
  id: string;
  type: NodeType;
  label: string;
  subtitle?: string;
  platform?: string;
  region?: string;
  icon?: string;
  tags?: string[];
  wireframeSpec?: {
    preset: 'browser' | 'mobile' | 'dashboard' | 'form' | 'chat';
    elements?: string[];
  };
  primitiveSpec?: {
    kind: 'rect' | 'rounded' | 'ellipse' | 'diamond' | 'text' | 'sticky' | 'divider';
    fill?: string;
    stroke?: string;
    strokeStyle?: 'solid' | 'dashed' | 'dotted';
    align?: 'left' | 'center' | 'right';
  };
}

export interface VizEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  protocol?: string;
  direction?: 'forward' | 'bidirectional' | 'none';
  style?: 'solid' | 'dashed' | 'dotted';
}

export interface VizCard {
  targetId: string; // matches a node or region id
  markdown: string;
  pinned?: boolean;
}

export interface VizTourStep {
  id: string;
  title: string;
  target: string[]; // node or region IDs to frame in camera
  padding?: number;
  zoom?: number;
  highlightEdges?: string[];
  openCard?: string;
  effect?: 'none' | 'spotlight' | 'pulse' | 'dim-others';
  edgeAnimation?: 'none' | 'packet' | 'pulse' | 'dash-flow';
  transitionMs?: number;
  autoAdvanceMs?: number;
  audioSrc?: string; // optional local/relative audio file
  narration: string; // Markdown body of the step
}

export interface VizLayoutOverrides {
  nodes: Record<string, { x: number; y: number; width?: number; height?: number }>;
  regions: Record<string, { x: number; y: number; width?: number; height?: number }>;
}

export interface VizFlow {
  id: string;
  label: string;
  description?: string;
  color?: string;
  displayMode?: 'isolate' | 'dim-others'; // hide non-flow nodes or dim them for context
  tour: VizTourStep[]; // each flow can have its own narrated camera walkthrough
}

export interface VizDocument {
  version: '0.1' | '0.2';
  meta: {
    title: string;
    description?: string;
    theme: 'paper' | 'midnight' | 'blueprint'; // default: 'paper'
    layout: { engine: 'elk' | 'manual'; direction: 'RIGHT' | 'DOWN' | 'LEFT' | 'UP' };
    voiceover?: { provider: 'web-speech' | 'audio' | 'off'; voice?: string; rate?: number };
  };
  regions: VizRegion[];
  nodes: (VizNode & { flows?: string[] })[];
  edges: (VizEdge & { flows?: string[] })[];
  flows: VizFlow[]; // named workflow overlays + per-flow walkthroughs on the shared canvas
  cards: Record<string, VizCard>;
  tour: VizTourStep[]; // default/overview walkthrough (backward compatible)
  layoutOverrides: VizLayoutOverrides;
}
```

---

## 3. Canvas, Camera & Rich Media Engine

### 3.1 Visual Direction & UX Principles (`paper` Default)
* **Default Theme (`paper`)**: Warm archival off-white canvas (`#FAF9F6`) with subtle dot grid, high-contrast ink typography (`#18181B`), crisp hairline borders, restrained accent palette per region, and soft elevation shadows. `midnight` and `blueprint` themes remain one-click toggles.
* **Progressive Disclosure**: Keep the infinite canvas unobstructed—floating minimal toolbar, collapsible split Markdown pane, and contextual inspector/card drawers that appear only when a node or tour step is selected.
* **Spatial Orientation**: Always show a subtle minimap toggle, zoom indicator, and smooth easing during camera jumps so viewers never lose spatial context.

### 3.2 Custom Node, Wireframe & Freeform Primitives
* **Architecture Nodes**: Service, Platform, Database, Agent, Actor—each with platform badges, status indicators, and an expandable **Card Anchor** indicator.
* **Wireframe Presets**: Declarative UI mockups (`browser`, `mobile`, `dashboard`, `form`, `chat`) rendered directly inside canvas nodes so product flows and backend architecture coexist on the same infinite canvas.
* **Freeform Primitives**: Resizable `rect`, `rounded`, `ellipse`, `diamond`, `text`, `sticky`, and `divider` elements for quick sketching, callouts, and custom wireframe composition without leaving the `.viz.md` model.
* **Regions (Subflows)**: Resizable, labeled bounding containers representing apps, cloud providers, teams, or network boundaries.

### 3.3 Walkthrough Camera Engine
* **Bounding-Box Framing**: Given `step.target` (one or more node/region IDs), computes the union bounding box in canvas coordinates and interpolates XYFlow's viewport (`fitBounds` / custom `requestAnimationFrame` cubic-bezier easing) over `transitionMs`.
* **Spotlight & Edge Flow**:
  * In `spotlight` / `dim-others` mode, non-targeted nodes and edges transition smoothly to `opacity: 0.22`.
  * Targeted edges render animated SVG `<circle>` packets (`animateMotion` along the SVG path) or glowing dash pulses.
* **Presentation HUD**:
  * Floating bottom timeline scrubber (Step `2 / 5`, Play/Pause, Prev/Next, Voiceover Mute, Speed).
  * Anchored **Narrative Overlay** (clean caption/explanation card) that never obscures the framed target nodes.
  * Keyboard controls: `Space` (play/pause), `←` / `→` (prev/next step), `F` (fit all), `P` (toggle Present Mode), `Esc` (exit walkthrough).

### 3.4 Voiceover & Rich Media
* **Web Speech API**: Automatically synthesizes `step.narration` (stripped of Markdown syntax) when voiceover is enabled. In autoplay mode, the engine advances to the next step after `Math.max(speechDuration, autoAdvanceMs)`.
* **Custom Audio Clips**: Optional local `.webm`/`.mp3` recording or upload per step, persisted in IndexedDB (or `./assets/` via File System Access API) and played via HTMLAudioElement / Web Audio API.

---

## 4. WebMCP & MCP Tool Layer Specification

`viz.gup.io` exposes a **Unified Tool Registry** backed by Zod schemas. On mount of the Studio/Viewer island, all tools are registered with `document.modelContext.registerTool()` (with `waitForToolsUntil()` during async initialization and `AbortController` cleanup on unmount).

### 4.1 Tool Catalog

| Tool Name | Annotations | Description | Key Inputs |
| :--- | :--- | :--- | :--- |
| `viz_get_document` | `readOnlyHint: true`, `untrustedContentHint: true` | Returns the structured JSON representation of the active visualization. | `{ includeLayout?: boolean }` |
| `viz_get_markdown` | `readOnlyHint: true`, `untrustedContentHint: true` | Serializes and returns the full `.viz.md` source text. | `{}` |
| `viz_load_markdown` | `readOnlyHint: false` | Parses, validates, and loads a complete `.viz.md` document onto the canvas. | `{ markdown: string, autoLayout?: boolean }` |
| `viz_upsert_region` | `readOnlyHint: false` | Creates or updates a region container on the canvas. | `{ id, label, parentRegion?, color?, style? }` |
| `viz_upsert_node` | `readOnlyHint: false` | Creates or updates a node (service, platform, wireframe, agent, etc.). | `{ id, type, label, region?, platform?, icon?, wireframeSpec? }` |
| `viz_delete_elements` | `readOnlyHint: false`, `consequentialHint: true` | Removes specified node, region, or edge IDs. | `{ nodeIds?, regionIds?, edgeIds? }` |
| `viz_connect_nodes` | `readOnlyHint: false` | Creates or updates a directed edge between two nodes. | `{ id?, from, to, label?, protocol?, style? }` |
| `viz_set_card` | `readOnlyHint: false` | Attaches or updates a rich Markdown card on a node or region. | `{ targetId, markdown, open?: boolean }` |
| `viz_upsert_tour_step` | `readOnlyHint: false` | Adds or updates a walkthrough camera step with narration and effects. | `{ id, title, target, highlightEdges?, openCard?, effect?, edgeAnimation?, narration, index? }` |
| `viz_auto_layout` | `readOnlyHint: false` | Runs the ELKjs Web Worker layout and clears manual position overrides. | `{ direction?: "RIGHT" \| "DOWN" \| "LEFT" \| "UP" }` |
| `viz_focus_target` | `readOnlyHint: false` | Smoothly pans and zooms the camera to frame specific node/region IDs. | `{ target: string[], padding?: number, transitionMs?: number }` |
| `viz_control_tour` | `readOnlyHint: false` | Controls walkthrough playback (`play`, `pause`, `next`, `prev`, `goto`, `exit`). | `{ action, stepId?, withVoiceover?: boolean }` |
| `viz_clear_canvas` | `readOnlyHint: false`, `consequentialHint: true` | Resets the active canvas to a blank document. | `{}` |

### 4.2 Registration Pattern (Chrome 152–160+ Compliant)

```ts
export function registerWebMcpTools(
  registry: VizToolRegistry,
  signal: AbortSignal
): Promise<void> {
  const ctx =
    (document as Document & { modelContext?: ModelContext }).modelContext ??
    (navigator as Navigator & { modelContext?: ModelContext }).modelContext;

  if (!ctx) return Promise.resolve();

  const registrationPromise = Promise.allSettled(
    registry.getAllTools().map((tool) =>
      ctx.registerTool(
        {
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputJsonSchema,
          outputSchema: tool.outputJsonSchema,
          annotations: tool.annotations,
          execute: async (input, { signal: execSignal }) => {
            return registry.execute(tool.name, input, execSignal);
          },
        },
        { signal }
      )
    )
  ).then(() => undefined);

  ctx.waitForToolsUntil?.(registrationPromise);
  return registrationPromise;
}
```

### 4.3 Live Agent Feedback
By subscribing to `toolactivated` and `toolcancel` on `document.modelContext`, the Studio displays a subtle **"Agent Editing: `viz_upsert_node`"** status pill and highlights newly created/updated nodes with a brief pulse animation so the human-in-the-loop always sees what the agent changed.

---

## 5. Security, Privacy & Public Repository Guardrails

Because the `viz-gup` repository is **public** and v1 is **purely client-side**:

1. **Zero Secrets Policy**:
   - No API keys, Cloudflare account IDs, or private tokens anywhere in the repository or client bundle.
   - `.gitignore` explicitly blocks `.env`, `.env.*`, `.dev.vars`, `.wrangler/`, `*.pem`, `*.key`, and local scratch files.
2. **XSS Prevention**:
   - All Markdown rendered in cards, step narrations, and tooltips passes through `DOMPurify` (strict allowlist; no inline `<script>`, `javascript:` URLs, or unsafe `<iframe>`s).
3. **Browser Security Headers (`public/_headers`)**:
   - Strict `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `worker-src 'self' blob:`, `connect-src 'self'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
4. **URL Sharing Safety**:
   - Client-side shareable links encode compressed `.viz.md` payloads in the URL hash (`#doc=...` via `fflate`/LZ-string) so diagram content is **never even sent in HTTP server logs** to Cloudflare.
