import rss from '@astrojs/rss';
import { getReleaseNoteRssItems } from '../../tools/docs';

export async function GET(context) {
  // feed readers only fetch new items; releases.json has the full history
  const items = (await getReleaseNoteRssItems()).slice(0, 50);
  return rss({
    title: 'FusionAuth Releases Feed',
    site: context.site,
    description: 'The latest releases of FusionAuth',
    author: {
      name: 'FusionAuth'
    },
    updated: items[0]?.pubDate,
    items,
  });
}