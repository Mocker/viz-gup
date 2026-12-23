import rawSkillMarkdown from '../../skills/viz-gup/SKILL.md?raw';

export type SkillTopic = 'all' | 'format' | 'example' | 'tools' | 'best-practices';

export const VIZ_SKILL_MARKDOWN = rawSkillMarkdown;

function extractSection(headingPrefix: string): string | null {
  const escaped = headingPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(^##\\s+${escaped}[\\s\\S]*?)(?=^##\\s+|$)`, 'm');
  const match = regex.exec(rawSkillMarkdown);
  return match?.[1]?.trim() ?? null;
}

export function getVizSkillContent(topic: SkillTopic = 'all'): string {
  switch (topic) {
    case 'format':
      return extractSection('2. The') ?? rawSkillMarkdown;
    case 'example':
      return extractSection('3. Complete') ?? rawSkillMarkdown;
    case 'tools':
      return extractSection('4. WebMCP') ?? rawSkillMarkdown;
    case 'best-practices':
      return extractSection('5. Authoring') ?? rawSkillMarkdown;
    default:
      return rawSkillMarkdown;
  }
}
