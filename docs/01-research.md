# Technology & Competitive Research

> **Project**: `viz.gup.io` (`viz-gup`)  
> **Scope**: Market landscape, canvas & layout engine evaluation, WebMCP (late-2026 standard) analysis, and Astro + Cloudflare hosting architecture.

---

## 1. Competitive Landscape

`viz.gup.io` sits at the intersection of four existing categories: **Infinite Canvas Whiteboards**, **Diagrams-as-Code**, **Interactive Architecture Models**, and **Zooming Presentation Tools**. No current open, client-first tool combines all four with a native AI agent tool interface (WebMCP).

| Tool | Category | Format / Storage | Infinite Canvas | Guided Camera Walkthrough | Voiceover / Rich Media | AI / WebMCP | License / Hosting |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Ilograph** | Architecture perspectives | Proprietary YAML (SaaS) | Partial (perspectives) | Yes (slide walkthroughs) | No | No | Proprietary SaaS |
| **LikeC4** | C4 architecture-as-code | `.c4` / `.likec4` DSL | Yes (pan/zoom) | Dynamic Views (step sequence) | No | CLI / MCP | Open Source (MIT) |
| **IcePanel** | Collaborative C4 | Cloud DB (SaaS) | Yes | Interactive Flows | No | No | Proprietary SaaS |
| **Eraser.io** | Docs + diagrams | Cloud + DiagramGPT DSL | Yes | No | No | AI gen only | Proprietary SaaS |
| **Excalidraw** | Freehand whiteboard | `.excalidraw` JSON | Yes | No | No | Community MCP | Open Source (MIT) |
| **tldraw** | Infinite canvas SDK | JSON store | Yes | No | No | Agent starter kit | **Source-available (Commercial / Watermark)** |
| **Obsidian JSON Canvas** | Spatial notes | `.canvas` (JSON Canvas 1.0) | Yes | No | Markdown cards only | Plugins | Open Spec (MIT) |
| **Mermaid / D2** | Text-to-diagram | Markdown / `.d2` | No (static SVG) | No | No | Text gen | MIT / MPL-2.0 |
| **Prezi / Reveal.js** | Zooming decks | Proprietary / HTML | Yes (Prezi) | Yes | Yes | No | Proprietary / MIT |
| **`viz.gup.io` (Target)** | **Narrated architecture & workflow canvas** | **`.viz.md` (Markdown + YAML)** | **Yes (nodes, regions, wireframes)** | **Yes (camera keyframes + edge pulses)** | **Yes (cards, overlays, TTS + audio)** | **Native WebMCP (`document.modelContext`)** | **Open, Client-First (Astro + Cloudflare)** |

### Key Takeaways & Positioning Wedge

1. **Ilograph & LikeC4 prove demand for "stepped architecture explanations"**, but Ilograph is locked behind proprietary YAML/SaaS and LikeC4 is strictly bound to C4 software architecture models. Neither supports general wireframes, cross-platform workflow storytelling, or narrated rich-media walkthroughs.
2. **Obsidian JSON Canvas (`.canvas`)** validated open, local-first spatial files. Supporting **JSON Canvas 1.0 import/export** in a later phase gives `viz.gup.io` immediate interoperability with the Obsidian ecosystem, while **`.viz.md`** serves as our richer, human-diffable, Markdown-first primary format.
3. **Markdown + WebMCP is the differentiator**: Because `.viz.md` is plain text, it lives natively in Git repos alongside code and ADRs. Because the browser exposes structured WebMCP tools, any AI agent can inspect the live canvas, build an architecture diagram, attach cards, and choreograph a narrated walkthrough on demand.

---

## 2. Core Technology Evaluation

### 2.1 Infinite Canvas Engine

| Option | License | Strengths | Weaknesses | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **`@xyflow/react` (XYFlow)** | **MIT** | First-class nodes, ports/handles, custom animated SVG edges, nested groups (regions), **full HTML/CSS/React inside nodes** (ideal for rich cards & wireframe components), smooth programmatic viewport/camera transitions (`setViewport`, `fitBounds`). | DOM/SVG overhead above ~500–800 simultaneous visible nodes. | **Recommended Primary** |
| `@xyflow/svelte` | MIT | Smaller bundle than React; same core engine. | Smaller third-party ecosystem for Markdown/animation/WebMCP hooks. | Viable alternative |
| `tldraw` | **Non-OSI (tldraw License)** | Best-in-class freehand drawing & multiplayer SDK. | Requires commercial license key for production or mandatory *"made with tldraw"* watermark; overkill for structured node/edge topologies. | **Rejected** (license & watermark conflict) |
| `Excalidraw` | MIT | Beloved hand-drawn aesthetic. | Weak structured topology (ports, subflows), poor support for rich interactive HTML cards/wireframes inside nodes. | Rejected for core (possible theme/export later) |
| `Konva` / `PixiJS` | MIT | Handles 10,000+ shapes smoothly on Canvas2D/WebGL. | Re-implementing rich Markdown cards, text selection, accessibility, and wireframe UI components in Canvas2D is prohibitively expensive. | Rejected |

**Decision**: Use **`@xyflow/react`** mounted inside an Astro React island (`client:only="react"`). Architecture diagrams, wireframes, and workflow walkthroughs typically contain 10–150 nodes—well within XYFlow's sweet spot—and DOM-based nodes unlock rich interactive cards, syntax-highlighted code blocks, embedded wireframes, and crisp CSS/SVG effects.

### 2.2 Automatic Graph Layout Engine

Humans and AI agents should not have to hand-compute pixel coordinates when authoring `.viz.md` files.

* **`elkjs` (Eclipse Layout Kernel — EPL-2.0)**: Supports hierarchical compound nodes (regions containing child nodes), directional layered layouts (`layered`), explicit port placement, and orthogonal edge routing.
* **Critical Performance Constraint**: Running ELK synchronously on the main thread can freeze the UI on larger graphs (a known issue seen in Mermaid 12). **`viz.gup.io` must run `elkjs` inside a dedicated Web Worker** (`elkjs/lib/elk-worker.min.js`) with cancellation support when rapid edits occur.
* **Hybrid Pinning Model**: Nodes without explicit coordinates are auto-laid out by ELK; once a user drags a node on the canvas, its coordinates are pinned in an optional `viz-layout` block at the bottom of the `.viz.md` file so Git diffs stay clean.

### 2.3 WebMCP Standard (Late-2026 State)

The W3C Web Machine Learning Community Group's **WebMCP** specification evolved rapidly through 2026 (Chrome 146–160). Designing to the **December 2026** API prevents immediate deprecation:

* **Surface**: **`document.modelContext`** (`navigator.modelContext` was deprecated in Chrome 150 and removed in Chrome 152). Feature-detect with `document.modelContext ?? navigator.modelContext` for transitional compatibility.
* **Async Registration & Lifecycle**:
  * `await document.modelContext.registerTool(tool, { signal })` returns a `Promise` (Chrome 151+).
  * Tool unregistration uses **`AbortController` / `AbortSignal`** (Chrome 148+; `unregisterTool`, `provideContext`, and `clearContext` were removed).
  * `document.modelContext.waitForToolsUntil(promise)` (Chrome 160+) signals browser agents to wait while the Astro/React canvas island hydrates and registers its tools.
* **Schemas & Execution**:
  * Both `inputSchema` and `outputSchema` (Chrome 159+) are standard JSON Schema objects.
  * `execute(inputObject, { signal })` receives a parsed JS object and an `AbortSignal` (Chrome 153/155+).
* **Safety Annotations (`ToolAnnotations`)**:
  * `readOnlyHint`: `true` for inspection/export tools.
  * `consequentialHint`: `true` for destructive actions (e.g., clearing canvas, overwriting a local file) so agents prompt the user before executing.
  * `untrustedContentHint`: `true` for tools returning user/external Markdown content.
  * `debugging`: `true` for internal diagnostic tools.
* **Events**: Listen to `toolactivated` and `toolcancel` on `document.modelContext` (Chrome 156+) to show live visual feedback on the canvas when an AI agent is actively editing it.
* **Non-WebMCP Fallback**: Because WebMCP is still rolling out across browsers, `viz.gup.io` will share a single **Tool Registry** that binds to:
  1. Native `document.modelContext` (when present).
  2. An in-app **Agent / Tool Console** (for testing and manual JSON-RPC invocation in any browser).
  3. Optional `window.postMessage` / local WebSocket bridge (Phase 3) for external desktop MCP clients.

### 2.4 Astro + Cloudflare Hosting Architecture

* **Astro (Static Output — `output: 'static'`)**:
  * Landing page, documentation, and gallery routes ship **zero client JavaScript** by default for instant load times and strong SEO.
  * The interactive canvas studio (`/studio`) and shareable viewer (`/view`) hydrate as isolated React islands (`client:only="react"`).
* **Cloudflare Pages (v1) & Workers Static Assets (Upgrade Path)**:
  * **v1 (Purely Client-Side)**: Astro builds to `dist/` and deploys directly to **Cloudflare Pages** via Git integration (`npm run build` → `dist/`). Security headers (`Content-Security-Policy`, `Permissions-Policy`) live in `public/_headers`.
  * **Future Upgrade Note**: Cloudflare now recommends **Cloudflare Workers with Static Assets** (`wrangler.jsonc` pointing at `./dist`) for new full-stack apps. Because our v1 output is a pure static `dist/` folder with zero server lock-in, migrating from Cloudflare Pages to Workers (if we later add R2 asset storage, D1 persistence, or edge sharing links) requires zero application refactoring.

### 2.5 Local-First File Access & Rich Media

* **File System Access API**: On Chromium desktop browsers, `showOpenFilePicker`, `showSaveFilePicker`, and `showDirectoryPicker` allow reading/writing `.viz.md` files directly on disk (ideal for Git-backed workflows).
* **Universal Fallback**: On Firefox/Safari/mobile, transparently fall back to `<input type="file">`, Blob downloads, and **IndexedDB** (`idb-keyval` / Dexie) auto-save so no user loses work.
* **Voiceover & Audio**:
  * **Tier 1 (Zero-dependency)**: Browser-native **Web Speech API** (`window.speechSynthesis`) reads each tour step's narration text aloud with selectable voices and playback rate.
  * **Tier 2 (Custom Audio)**: Users can record voiceovers via `MediaRecorder` or attach `.mp3`/`.webm` clips stored locally in IndexedDB (or relative `./assets/` paths when using a local directory) and synced to tour steps via the Web Audio API.
