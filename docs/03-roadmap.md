# Implementation Plan & Roadmap

> **Project**: `viz.gup.io` (`viz-gup`)  
> **Stack**: Astro (static) + React 19 + TypeScript + Tailwind CSS v4 + `@xyflow/react` + `elkjs` (Web Worker) + Zustand + CodeMirror 6 + Cloudflare Pages.

---

## 1. Proposed Repository Structure

```text
viz-gup/
├── .gitignore                  # Strict public-repo exclusions (.env*, .dev.vars, dist/, etc.)
├── astro.config.mjs            # Static output + @astrojs/react + Tailwind v4
├── package.json
├── tsconfig.json
├── public/
│   ├── _headers                # CSP & security headers for Cloudflare Pages
│   └── examples/               # Built-in showcase .viz.md walkthroughs
├── docs/
│   ├── 01-research.md
│   ├── 02-architecture-and-spec.md
│   └── 03-roadmap.md
└── src/
    ├── layouts/
    │   └── BaseLayout.astro
    ├── pages/
    │   ├── index.astro         # Zero-JS landing page & example gallery
    │   ├── studio.astro        # Interactive editor shell (mounts StudioApp client:only)
    │   └── view.astro          # Clean presentation-only viewer (URL hash or file)
    ├── core/
    │   ├── schema.ts           # Zod schemas & TypeScript types for VizDocument
    │   ├── parser.ts           # .viz.md -> VizDocument (remark + js-yaml)
    │   ├── serializer.ts       # VizDocument -> clean .viz.md round-trip
    │   ├── layout.ts           # ELKjs Web Worker client & bounding-box math
    │   ├── layout.worker.ts    # Dedicated Web Worker running elkjs
    │   ├── store.ts            # Zustand + zundo undo/redo store
    │   └── storage.ts          # File System Access API + IndexedDB + hash-URL codec
    ├── webmcp/
    │   ├── registry.ts         # Unified tool definitions (Zod -> JSON Schema)
    │   ├── adapter.ts          # document.modelContext registration & event listeners
    │   └── bridge.ts           # In-app Tool Inspector & postMessage/MCP bridge
    └── components/
        ├── StudioApp.tsx       # Top-level split-pane studio (Canvas + Markdown + Inspector)
        ├── canvas/
        │   ├── VizCanvas.tsx   # @xyflow/react wrapper + camera controller
        │   ├── nodes/          # ServiceNode, PlatformNode, WireframeNode, RegionNode
        │   └── edges/          # AnimatedFlowEdge (packet/pulse SVG animations)
        ├── presentation/
        │   ├── TourHud.tsx     # Timeline scrubber, Play/Pause, keyboard shortcuts
        │   ├── NarrativeOverlay.tsx # Step explanation & sanitized Markdown card
        │   └── VoiceoverEngine.ts   # Web Speech API + Web Audio clip playback
        └── editor/
            ├── MarkdownPane.tsx # CodeMirror 6 editor with live validation diagnostics
            ├── CardDrawer.tsx   # Rich card viewer/editor attached to nodes/regions
            └── ToolConsole.tsx  # Built-in WebMCP tool tester & live call log
```

---

## 2. Phased Delivery Roadmap

### Phase 0: Foundation, Scaffolding & Public Repo Hygiene (Week 1)
**Goal**: Clean Astro + React + Tailwind + Cloudflare Pages deployment pipeline with zero-JS landing shell and strict public-repo guardrails.

- [ ] Initialize Astro project (`output: 'static'`) with TypeScript strict mode, `@astrojs/react`, and Tailwind CSS v4.
- [ ] Add `.gitignore`, `LICENSE` (MIT), `README.md`, and `public/_headers` (CSP + `Permissions-Policy`).
- [ ] Configure Vitest + Playwright for unit and browser verification.
- [ ] Verify `npm run build` outputs clean static `dist/` ready for Cloudflare Pages Git integration.
- [ ] Create landing page (`/`) and empty `/studio` island mount.

**Exit Criteria**: `dist/` builds cleanly in < 10s, deploys to Cloudflare Pages preview, and passes automated lint/typecheck.

---

### Phase 1: Core Infinite Canvas & `.viz.md` Round-Trip Engine (Weeks 2–3)
**Goal**: Bidirectional editing between a `.viz.md` Markdown file and an interactive infinite canvas with Web Worker auto-layout.

- [ ] Implement `src/core/schema.ts` (Zod validation for `VizDocument` v0.1).
- [ ] Build `parser.ts` and `serializer.ts` with lossless round-trip unit tests (preserving prose, card Markdown, and optional `viz-layout`).
- [ ] Implement `layout.worker.ts` using `elkjs` to lay out nested regions (`compound` nodes) and directional graphs off the main thread.
- [ ] Build `VizCanvas.tsx` on `@xyflow/react` with `paper` light theme default and custom nodes:
  - `RegionNode` (labeled container/platform boundary)
  - `ServiceNode` / `PlatformNode` / `AgentNode` / `DatabaseNode`
  - `WireframeNode` (declarative `browser`, `mobile`, `dashboard`, `form`, `chat` presets)
  - `PrimitiveNode` (resizable freeform `rect`, `rounded`, `ellipse`, `diamond`, `text`, `sticky`, `divider`)
- [ ] Add split-pane `MarkdownPane.tsx` (CodeMirror 6) with inline Zod error markers and debounced live canvas sync.
- [ ] Implement local-first persistence:
  - File System Access API (`Open .viz.md`, `Save`, `Save As`)
  - IndexedDB auto-save + fallback download/upload for Firefox/Safari
  - Undo/redo (`zundo`) and 3 starter `.viz.md` templates.

**Exit Criteria**: User can open a local `.viz.md` file, drag nodes or edit Markdown in either pane, auto-layout without UI jank, and save clean Git-diffable `.viz.md` back to disk.

---

### Phase 2: Card Layer, Camera Walkthroughs & Rich Media (Weeks 4–5)
**Goal**: Transform any diagram into an interactive, animated, narrated architectural presentation.

- [ ] Build **Card Layer**: Click any node or region to open its attached Markdown card (sanitized with `DOMPurify`), edit card Markdown, or pin/unpin cards.
- [ ] Build **Camera Walkthrough Engine**:
  - Smooth interpolated pan/zoom framing one or multiple target IDs (`target: [...]`).
  - `spotlight` / `dim-others` visual focus layer.
  - Custom `AnimatedFlowEdge` supporting `packet` (traveling dot/orb along edge path), `pulse`, and `dash-flow` animations tied to `highlightEdges`.
- [ ] Build **Presentation HUD (`TourHud.tsx` & `NarrativeOverlay.tsx`)**:
  - Present Mode (`/view` or fullscreen toggle in `/studio`) hiding editor chrome.
  - Step timeline, keyboard navigation (`Space`, `←`, `→`, `Esc`), and step editor drawer to visually author tour steps.
- [ ] Build **Voiceover & Audio Engine**:
  - Web Speech API TTS narration synced to step progression.
  - Local audio recording (`MediaRecorder`) and `.mp3`/`.webm` attachment stored in IndexedDB per step.
- [ ] Add **Client-Side Shareable Links**: Compress `.viz.md` into `#doc=...` URL hash so anyone can share an interactive walkthrough on `viz.gup.io/view#doc=...` with zero backend.

**Exit Criteria**: A multi-platform architecture `.viz.md` plays smoothly from start to finish with animated camera pans, edge packet flows, opened cards, and synced voiceover.

---

### Phase 3: Native WebMCP & AI Agent Integration (Weeks 6–7)
**Goal**: Make `viz.gup.io` natively controllable by browser AI agents via `document.modelContext` and testable in any browser.

- [ ] Implement `src/webmcp/registry.ts` with all 13 core tools (`viz_get_document`, `viz_load_markdown`, `viz_upsert_node`, `viz_connect_nodes`, `viz_set_card`, `viz_upsert_tour_step`, `viz_auto_layout`, `viz_focus_target`, `viz_control_tour`, etc.) with strict Zod `inputSchema` and `outputSchema`.
- [ ] Implement `src/webmcp/adapter.ts` targeting late-2026 Chrome WebMCP (`document.modelContext.registerTool`, `AbortSignal`, `waitForToolsUntil`, `ToolAnnotations`, `ontoolactivated`/`ontoolcancel`).
- [ ] Add live **"Agent Active"** visual indicator and node-creation pulse animations when tools are invoked externally.
- [ ] Build in-app **WebMCP Tool Console** so developers and users on any browser can inspect schemas, invoke tools manually, and view execution logs.
- [ ] Add **Export Utilities**: Static PNG/SVG snapshot export, standalone self-contained HTML presentation export, and **Obsidian JSON Canvas (`.canvas`)** import/export.

**Exit Criteria**: Verified end-to-end with Chrome's WebMCP flag (`chrome://flags/#enable-webmcp-testing`) and Model Context Tool Inspector Extension: an agent can construct a 5-node architecture, attach cards, create a 3-step walkthrough, and play it live.

---

### Phase 3.5: Flows & Multi-Flow Walkthroughs (Next Milestone)
**Goal**: Support a single master architecture `.viz.md` canvas where components belong to one or more toggleable **Flows**, each with its own attached camera walkthrough animation.

- [ ] Extend `.viz.md` schema, parser, and serializer:
  - Optional `flows: [flow-id, ...]` membership on nodes, regions, and edges.
  - Top-level `flows:` registry in `viz-graph` (`id`, `label`, `color`, `displayMode`).
  - Per-flow walkthrough sections (`## tour:<flow-id>` alongside default `## tour`) so multiple narrated walkthroughs live inside the same `.viz.md` file.
- [ ] Add **Flows Toggle Bar / Panel** in Studio & Viewer:
  - Toggle `Full Architecture` or one/more individual Flows on/off.
  - Switch between **Isolate** (show only selected Flow elements) and **Dim others** (keep dimmed master architecture context).
  - Assign/unassign selected nodes & edges to Flows directly from the Inspector drawer.
- [ ] **Per-Flow Presentation & Authoring**:
  - Pick which Flow's walkthrough to play (`Present: Ticket Ingest`, `Present: P0 Escalation`, etc.).
  - Visually save/record step-through animations onto a Flow (capture current selection/viewport + card + narration into `## tour:<flow-id>`).
- [ ] Add WebMCP flow tools (`viz_upsert_flow`, `viz_assign_flows`, `viz_set_active_flows`) so AI agents can slice a master architecture into multiple narrated Flows automatically.

---

### Phase 4: Mobile Experience, Ecosystem & Optional Cloud Extensions (Future)
**Goal**: Polish mobile/tablet ergonomics and optional cloud/CLI extensions once the core client-first workflow is battle-tested.

- [ ] **Mobile & Tablet UX Overhaul**: Collapsible toolbar drawer, touch-optimized canvas gestures, bottom-sheet Inspector/Card viewer, and compact mobile Presentation HUD for `/studio` and `/view`.
- [ ] **Local MCP Bridge CLI (`npx viz-gup-mcp`)**: Bridges local desktop agents (Claude Desktop, Cursor, Antigravity) to a live `viz.gup.io` browser tab over `localhost` WebSocket.
- [ ] **Video / WebM Walkthrough Recorder**: Client-side `MediaRecorder` + canvas capture to export any Flow walkthrough directly as a `.webm`/`.mp4` video.
- [ ] **Optional Cloudflare Workers + R2/D1 Backend**: Short-link hosting (`viz.gup.io/p/<slug>`), hosted audio assets, and optional real-time multiplayer via Cloudflare Durable Objects—enabled without rewriting the static frontend.

---

## 3. Confirmed Decisions & Remaining Choice

- **Default Theme**: `paper` (light editorial/archival aesthetic with subtle dot grid and crisp ink borders; `midnight` and `blueprint` as toggles).
- **Wireframe & Drawing Support**: Both **declarative wireframe presets** (`browser`, `mobile`, `dashboard`, `form`, `chat`) and **freeform primitives** (`rect`, `rounded`, `ellipse`, `diamond`, `text`, `sticky`, `divider`).
- **Package Manager**: `pnpm` (strict dependency isolation, fast installs, workspace-ready for future parser/MCP packages).
