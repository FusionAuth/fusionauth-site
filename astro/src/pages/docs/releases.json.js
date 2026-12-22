import { getCollection } from 'astro:content';
import { parseReleaseItems, FALLBACK_DESCRIPTION, releaseUrl, compareVersionsDesc } from 'src/tools/docs/parseReleaseItems';

export async function GET() {
  const raw = await getCollection('releases');

  const releases = raw
    .map(item => {
      const { version, name, date, description } = item.data;
      return {
        version,
        ...(name != null && { name }),
        date: date.toISOString().slice(0, 10),
        description: description ?? FALLBACK_DESCRIPTION(version),
        url: releaseUrl(version),
        items: parseReleaseItems(item.body ?? ''),
      };
    })
    .sort((a, b) => compareVersionsDesc(a.version, b.version));

  return new Response(JSON.stringify({ releases }, null, 2), {
    headers: { 'Content-Type': 'application/json' },
  });
}
