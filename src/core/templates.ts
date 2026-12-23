export interface VizTemplate {
  id: string;
  name: string;
  filename: string;
  markdown: string;
}

export const VIZ_TEMPLATES: VizTemplate[] = [
  {
    id: 'ai-support-triage',
    name: 'AI Support Triage Architecture',
    filename: 'ai-support-triage.viz.md',
    markdown: `---
viz: "0.1"
title: "AI Support Triage Architecture"
description: "How customer tickets flow from a web portal through Cloudflare edge orchestration into Zendesk and Slack."
theme: "paper"
layout:
  engine: "elk"
  direction: "RIGHT"
---

# AI Support Triage Architecture

\`\`\`viz-graph
regions:
  - id: client-layer
    label: "Customer Touchpoints"
    color: "#1D4ED8"
  - id: orchestration
    label: "Cloudflare Edge & AI"
    color: "#0F766E"
  - id: systems
    label: "Core Platforms"
    color: "#7C3AED"

nodes:
  - id: portal
    type: wireframe
    region: client-layer
    label: "Support Portal"
    platform: "Astro"
    wireframeSpec:
      preset: "browser"
      elements:
        - "Bug Report Form"
        - "Screenshot Upload"
  - id: worker
    type: service
    region: orchestration
    label: "Ingest Worker"
    platform: "Cloudflare Workers"
  - id: triage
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
  - id: pii-note
    type: primitive
    label: "PII scrubbed at edge"
    primitiveSpec:
      kind: "sticky"
      fill: "#FEF3C7"

edges:
  - id: e1
    from: portal
    to: worker
    label: "POST /ticket"
    protocol: "HTTPS"
  - id: e2
    from: worker
    to: triage
    label: "Classify & Enrich"
    protocol: "RPC"
  - id: e3
    from: triage
    to: zendesk
    label: "Create Ticket"
    protocol: "REST"
  - id: e4
    from: triage
    to: slack
    label: "P0 Alert"
    protocol: "Webhook"
    style: "dashed"
\`\`\`

## card:portal

### Customer Support Portal
Collects structured bug reports, screenshots, and session context from signed-in users.

- **Auth**: Passkey / OAuth2
- **Latency budget**: under 150ms TTFB

## card:triage

### Triage Agent
Classifies severity (P0 to P3), identifies product area, and drafts an initial support response before routing.

## tour

### step:overview
\`\`\`yaml
title: "System Overview"
target: ["client-layer", "orchestration", "systems"]
effect: "none"
\`\`\`
Follow a customer support ticket from initial web submission through AI classification and downstream routing.

### step:ingest
\`\`\`yaml
title: "1. Edge Ingestion"
target: ["portal", "worker"]
highlightEdges: ["e1"]
openCard: "portal"
\`\`\`
Requests arrive at the Cloudflare Ingest Worker over HTTPS, validating the schema and scrubbing PII before calling the model.

### step:fanout
\`\`\`yaml
title: "2. AI Classification & Fan-Out"
target: ["triage", "zendesk", "slack"]
highlightEdges: ["e2", "e3", "e4"]
openCard: "triage"
edgeAnimation: "pulse"
\`\`\`
All tickets are logged in Zendesk while P0 incidents immediately trigger a Slack escalation webhook.
`,
  },
  {
    id: 'checkout-wireframe-flow',
    name: 'Mobile Checkout Wireframe Flow',
    filename: 'mobile-checkout-flow.viz.md',
    markdown: `---
viz: "0.1"
title: "Mobile Checkout Wireframe Flow"
theme: "paper"
layout:
  engine: "elk"
  direction: "RIGHT"
---

# Mobile Checkout Wireframe Flow

\`\`\`viz-graph
regions:
  - id: mobile-ui
    label: "iOS & Web Checkout UI"
    color: "#1D4ED8"
  - id: payments
    label: "Payment & Ledger"
    color: "#0F766E"

nodes:
  - id: cart-screen
    type: wireframe
    region: mobile-ui
    label: "Cart Summary"
    wireframeSpec:
      preset: "mobile"
      elements:
        - "Line Items"
        - "Promo Code"
        - "Pay Button"
  - id: checkout-api
    type: service
    region: payments
    label: "Checkout API"
    platform: "Edge Function"
  - id: stripe
    type: platform
    region: payments
    label: "Payment Intent"
    platform: "Stripe"
  - id: ledger-db
    type: database
    region: payments
    label: "Orders Ledger"
    platform: "Postgres"

edges:
  - id: e1
    from: cart-screen
    to: checkout-api
    label: "Create Session"
    protocol: "HTTPS"
  - id: e2
    from: checkout-api
    to: stripe
    label: "Authorize"
    protocol: "REST"
  - id: e3
    from: checkout-api
    to: ledger-db
    label: "Write Order"
    protocol: "SQL"
\`\`\`

## card:cart-screen

### Cart Summary Screen
Displays itemized pricing, shipping estimate, and one-tap Apple Pay / card checkout.
`,
  },
  {
    id: 'blank-canvas',
    name: 'Blank Starter',
    filename: 'untitled.viz.md',
    markdown: `---
viz: "0.1"
title: "Untitled Architecture"
theme: "paper"
layout:
  engine: "elk"
  direction: "RIGHT"
---

# Untitled Architecture

\`\`\`viz-graph
nodes:
  - id: client
    type: wireframe
    label: "Web App"
    wireframeSpec:
      preset: "browser"
  - id: api
    type: service
    label: "API Service"
    platform: "Cloudflare Workers"

edges:
  - id: e1
    from: client
    to: api
    label: "Fetch Data"
    protocol: "HTTPS"
\`\`\`
`,
  },
];

export const DEFAULT_TEMPLATE = VIZ_TEMPLATES[0]!;
