import rss from '@astrojs/rss';
import { Marked } from 'marked';
import { absolutizeLinks, docsChangeUrl, getDocsChanges } from '../../tools/docs';
import { docsChangeCategories, docsChangeImpact } from '../../tools/docs/docsChangeCategories';

const md = new Marked();

// one item per change, so each change posts to Slack when the PR merges
export async function GET(context) {
  const entries = await getDocsChanges();
  const items = await Promise.all(entries.map(async entry => {
    const label = docsChangeCategories.find(c => c.id === entry.data.category).label;
    const impact = entry.data.impact ? `<p>${docsChangeImpact.label}.</p>` : '';
    return {
      title: entry.data.title,
      link: docsChangeUrl(entry.id),
      pubDate: entry.data.date,
      categories: entry.data.impact ? [label, docsChangeImpact.label] : [label],
      description: impact + await md.parse(absolutizeLinks(entry.body ?? '')),
    };
  }));
  // Slack skips an item that isn't newer than the last one it posted, so entries that share a date
  // get one second each, in PR order, since a later PR usually merges later; an entry with no pr is newest
  const sameDay = new Map();
  for (const [i, entry] of entries.entries()) {
    const day = entry.data.date.toISOString();
    if (!sameDay.has(day)) sameDay.set(day, []);
    sameDay.get(day).push(i);
  }
  for (const indexes of sameDay.values()) {
    indexes.sort((a, b) => (entries[a].data.pr ?? Infinity) - (entries[b].data.pr ?? Infinity) || entries[a].id.localeCompare(entries[b].id));
    indexes.forEach((index, second) => {
      items[index].pubDate = new Date(entries[index].data.date.valueOf() + second * 1000);
    });
  }
  items.sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

  // feed readers only fetch new items, so the feed carries the latest 100
  items.splice(100);
  return rss({
    title: 'FusionAuth Docs Changelog',
    // the channel link: the changelog page, not the site root
    site: new URL('/docs/docs-changelog', context.site).href,
    trailingSlash: false,
    description: 'Changes to the FusionAuth docs, such as new guides, corrections, and moved pages.',
    items,
  });
}
