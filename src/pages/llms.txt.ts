import type { APIRoute } from 'astro';

const LLMS_TXT = `# viz.gup.io

> Client-first, Markdown-backed infinite canvas for wireframes, workflows, multi-flow system architectures, and narrated camera walkthroughs (.viz.md v0.2), controllable via browser-native WebMCP (document.modelContext).

## Agent Skill & Format Specification

- [SKILL.md](https://viz.gup.io/SKILL.md): Complete .viz.md v0.2 authoring specification, Flows syntax, wireframe/primitive presets, and WebMCP tool reference.

## Interactive Routes

- [Studio](https://viz.gup.io/studio/): Full editor with infinite canvas, Flows toggle bar, live Markdown sync, and 17 WebMCP tools registered on document.modelContext (including viz_get_skill).
- [Viewer](https://viz.gup.io/view/): Clean presentation-only walkthrough player supporting #doc= links and uploaded .viz.md files.

## Source & Documentation

- [Repository](https://github.com/Mocker/viz-gup)
- [Architecture & Spec](https://github.com/Mocker/viz-gup/blob/main/docs/02-architecture-and-spec.md)
`;

export const GET: APIRoute = () => {
  return new Response(LLMS_TXT, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
