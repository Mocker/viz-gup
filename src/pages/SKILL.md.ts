import type { APIRoute } from 'astro';
import { VIZ_SKILL_MARKDOWN } from '@/webmcp/skill';

export const GET: APIRoute = () => {
  return new Response(VIZ_SKILL_MARKDOWN, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
};
