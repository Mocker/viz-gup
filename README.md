# viz.gup.io (`viz-gup`)

An open, client-first, Markdown-backed infinite canvas for wireframes, workflows, and multi-platform system architecture diagrams, featuring guided camera walkthroughs, attached cards, rich media narration, and browser-native WebMCP tools.

## Architecture & Docs

- [Agent Skill (`SKILL.md`)](skills/viz-gup/SKILL.md) — also served live at `https://viz.gup.io/SKILL.md`, `https://viz.gup.io/llms.txt`, and via WebMCP (`viz_get_skill`)
- [Technology & Competitive Research](docs/01-research.md)
- [Architecture, `.viz.md` Spec & WebMCP API](docs/02-architecture-and-spec.md)
- [Implementation Plan & Roadmap](docs/03-roadmap.md)

## Tech Stack (v1 Client-First)

- **Framework & Hosting**: Astro (`output: 'static'`) on Cloudflare Pages
- **Interactive Studio**: React 19 + Tailwind CSS v4 + `@xyflow/react` + `elkjs` (Web Worker)
- **Format**: `.viz.md` (human-readable Markdown + YAML frontmatter/blocks validated with Zod)
- **Agent Integration**: WebMCP (`document.modelContext`)

## Development

```bash
pnpm install
pnpm dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start local Astro dev server |
| `pnpm build` | Build static site to `dist/` |
| `pnpm preview` | Preview built `dist/` locally |
| `pnpm check` | Run Astro & TypeScript checks |
| `pnpm test` | Run Vitest unit tests |

## Deployment (Cloudflare Workers with Static Assets)

Connect this repository in Cloudflare (**Compute → Workers & Pages → Create → Import a repository**) with:
- **Build command**: `pnpm build`
- **Deploy command**: `pnpm exec wrangler deploy`

Static asset routing is configured in [wrangler.jsonc](wrangler.jsonc) (`./dist`). Security and CSP headers live in [public/_headers](public/_headers).
