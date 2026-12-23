---
name: viz-gup
description: Author, edit, and present interactive Markdown-backed architecture diagrams, wireframes, multi-flow overlays, and narrated camera walkthroughs (.viz.md v0.2) for viz.gup.io, both as local files and live via WebMCP tools.
---

# viz.gup.io Authoring & WebMCP Skill

Use this skill whenever the user wants to create, modify, or present a system architecture diagram, workflow, wireframe map, or narrated walkthrough in `.viz.md` format or directly inside `https://viz.gup.io/studio/`.

---

## 1. Quick Decision: File vs. Live WebMCP

- **Building a full diagram from scratch via WebMCP**: Prefer a single call to `viz_load_markdown` with a complete `.viz.md` v0.2 document and `autoLayout: true`. This is faster, atomic, and produces cleaner layouts than calling `viz_upsert_node` 15 times.
- **Editing an existing diagram via WebMCP**: Call `viz_get_document` or `viz_get_markdown` first to inspect existing IDs, then use targeted tools (`viz_upsert_node`, `viz_connect_nodes`, `viz_upsert_flow`, `viz_assign_flows`, `viz_set_card`, `viz_upsert_tour_step`).
- **Offline / repo workflow**: Write a `.viz.md` file directly in the user's repo. They can open or upload it at `https://viz.gup.io/studio/` or `https://viz.gup.io/view/`.

---

## 2. The `.viz.md` v0.2 Format Specification

A `.viz.md` file is standard Markdown with structured YAML blocks:

1. **YAML Frontmatter** (`--- ... ---`):
   - `viz`: `"0.2"` (or `"0.1"` if no `flows` are used)
   - `title`: Human-readable diagram title
   - `description`: Optional one-line summary
   - `theme`: `"paper"` (default), `"midnight"`, or `"blueprint"`
   - `layout`: `{ engine: "elk", direction: "RIGHT" | "DOWN" | "LEFT" | "UP" }`
   - `voiceover` (optional): `{ provider: "web-speech" | "audio" | "off", rate: 1.0 }`

2. **` ```viz-graph ` Fenced Block (YAML)**:
   - `flows`: Named workflow overlays on the shared master architecture (`id`, `label`, `color`, `displayMode`: `"isolate"` | `"dim-others"`).
   - `regions`: Labeled bounding containers (`id`, `label`, `parentRegion?`, `color?`, `style?`: `"solid" | "dashed" | "glass"`, `flows?`).
   - `nodes`: Components on the canvas:
     - `id` (unique kebab-case slug), `label` (concise, 2–4 words), `type`:
       - Architecture: `"service"`, `"platform"`, `"database"`, `"agent"`, `"actor"`, `"note"`
       - Declarative UI mockup: `"wireframe"` with `wireframeSpec: { preset: "browser" | "mobile" | "dashboard" | "form" | "chat", elements?: string[] }`
       - Freeform primitive: `"primitive"` with `primitiveSpec: { kind: "rect" | "rounded" | "ellipse" | "diamond" | "text" | "sticky" | "divider", fill?, stroke?, strokeStyle? }`
     - Optional: `region` (matches a region `id`), `platform` (e.g. `"Cloudflare Workers"`, `"Stripe"`), `subtitle`, `flows: string[]` (multi-flow membership).
   - `edges`: Directed connections (`id`, `from`, `to`, `label?`, `protocol?`, `direction?`: `"forward" | "bidirectional" | "none"`, `style?`: `"solid" | "dashed" | "dotted"`, `flows?: string[]`).

3. **Attached Rich Cards (`## card:<id>`)**:
   - Attach Markdown prose, bullet specs, or fenced code snippets to any `node` or `region` ID.
   - Cards are sanitized with DOMPurify—use clean GFM Markdown (no raw `<script>` tags).

4. **Walkthrough Presentations (`## tour` and `## tour:<flow-id>`)**:
   - `## tour` defines the default full-architecture overview walkthrough.
   - `## tour:<flow-id>` defines a Flow-specific walkthrough attached to that Flow on the **same** master canvas.
   - Each step is a `### step:<step-id>` heading followed by a ` ```yaml ` config block and Markdown narration body:
     - `title`: Step heading
     - `target`: Non-empty array of node and/or region IDs to frame with the camera
     - `highlightEdges`: Optional array of edge IDs to animate
     - `openCard`: Optional node/region ID whose `## card:<id>` should open alongside narration
     - `effect`: `"spotlight"` (default), `"dim-others"`, `"pulse"`, or `"none"`
     - `edgeAnimation`: `"packet"` (traveling orb, default), `"pulse"`, `"dash-flow"`, or `"none"`
     - `transitionMs`: Camera pan/zoom duration in ms (default `800`)
     - `autoAdvanceMs`: Autoplay delay in ms (optional)

5. **Layout (` ```viz-layout `)**:
   - **Omit `viz-layout` when generating diagrams.** The studio's off-main-thread ELKjs Web Worker automatically computes clean hierarchical coordinates. `viz-layout` is only written when a human manually drags nodes.

---

## 3. Complete `.viz.md` v0.2 Example

````markdown
---
viz: "0.2"
title: "Order Fulfillment Architecture"
theme: "paper"
layout:
  engine: "elk"
  direction: "RIGHT"
---

# Order Fulfillment Architecture

```viz-graph
flows:
  - id: checkout
    label: "Checkout Flow"
    color: "#1D4ED8"
  - id: refund
    label: "Refund Flow"
    color: "#DC2626"

regions:
  - id: storefront
    label: "Customer App"
    color: "#1D4ED8"
  - id: backend
    label: "Commerce Core"
    color: "#0F766E"

nodes:
  - id: web-cart
    type: wireframe
    region: storefront
    label: "Checkout Screen"
    flows: ["checkout"]
    wireframeSpec:
      preset: "browser"
      elements: ["Order Summary", "Pay Now"]
  - id: orders-api
    type: service
    region: backend
    label: "Orders API"
    platform: "Cloudflare Workers"
    flows: ["checkout", "refund"]
  - id: stripe
    type: platform
    region: backend
    label: "Payments"
    platform: "Stripe"
    flows: ["checkout", "refund"]

edges:
  - id: e1
    from: web-cart
    to: orders-api
    label: "Create Order"
    protocol: "HTTPS"
    flows: ["checkout"]
  - id: e2
    from: orders-api
    to: stripe
    label: "Charge / Refund"
    protocol: "REST"
    flows: ["checkout", "refund"]
```

## card:orders-api

### Orders API
Validates inventory, creates idempotent payment intents, and records ledger state.

## tour:checkout

### step:submit
```yaml
title: "Customer Submits Order"
target: ["web-cart", "orders-api"]
highlightEdges: ["e1"]
openCard: "orders-api"
effect: "spotlight"
edgeAnimation: "packet"
```
The Checkout Screen posts the cart payload to the Orders API over HTTPS.

### step:charge
```yaml
title: "Authorize Payment"
target: ["orders-api", "stripe"]
highlightEdges: ["e2"]
edgeAnimation: "pulse"
```
Orders API creates a Stripe PaymentIntent and waits for confirmation.
````

---

## 4. WebMCP Tool Reference (`document.modelContext`)

| Tool | Purpose |
| :--- | :--- |
| `viz_get_skill` | Returns this skill guide (optional `topic`: `all`, `format`, `flows`, `tour`, `wireframes`, `tools`). |
| `viz_get_document` | Reads the normalized JSON AST of the active canvas. |
| `viz_get_markdown` | Returns the full serialized `.viz.md` source. |
| `viz_load_markdown` | Validates and loads a complete `.viz.md` document (recommended for full generation). |
| `viz_upsert_region` | Creates or updates a region container. |
| `viz_upsert_node` | Creates or updates an architecture, wireframe, or primitive node. |
| `viz_connect_nodes` | Connects two nodes with a labeled/protocol edge. |
| `viz_delete_elements` | Removes nodes, regions, or edges (`consequentialHint: true`). |
| `viz_set_card` | Attaches or updates Markdown card content on a node or region. |
| `viz_upsert_flow` | Creates or updates a named workflow Flow. |
| `viz_assign_flows` | Assigns/removes Flows on nodes, edges, or regions (`add`, `replace`, `remove`). |
| `viz_set_active_flows` | Toggles which Flows are displayed (`[]` shows Full Architecture) and `isolate` vs `dim-others`. |
| `viz_upsert_tour_step` | Adds or updates a walkthrough step on the overview tour or a specific `flowId`. |
| `viz_control_tour` | Plays, pauses, steps, or exits the overview or a specific `flowId` walkthrough. |
| `viz_focus_target` | Smoothly pans and zooms the camera onto target node/region IDs. |
| `viz_auto_layout` | Runs ELKjs layout in the Web Worker and clears manual position overrides. |
| `viz_clear_canvas` | Resets the canvas to a blank document (`consequentialHint: true`). |

---

## 5. Authoring Best Practices

1. **Keep labels crisp**: Node labels should be 2–4 words; put detailed specs, API payloads, and SLAs in `## card:<id>`.
2. **Keep edge labels short**: Combine a 2-word action (`Create Ticket`) + short `protocol` (`REST`, `HTTPS`, `RPC`, `Webhook`) so labels fit cleanly between nodes.
3. **Design one master architecture, many Flows**: Reuse shared infrastructure nodes across multiple `flows: [...]` instead of duplicating nodes. Give each major user journey its own `## tour:<flow-id>`.
4. **Choreograph steps progressively**: Start an overview tour with all regions (`effect: "none"`), then zoom into 2–3 connected nodes per step with `highlightEdges` and `openCard` on the focal component.
5. **Respect URL sharing limits**: Client-side `#doc=` links are capped at 16 KB compressed. For very large multi-flow architectures, instruct the user to use **Download `.md`**.
