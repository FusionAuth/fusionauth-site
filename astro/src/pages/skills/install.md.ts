import skill from '../../../extractedcode/fusionauth-skills/skills/install-fusionauth-docker/SKILL.md?raw';

export const GET = () => new Response(skill, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });