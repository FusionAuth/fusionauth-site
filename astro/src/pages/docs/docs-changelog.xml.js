import rss from '@astrojs/rss';
import { Marked } from 'marked';
import { absolutizeLinks, docsChangeUrl, getDocsChanges } from '../../tools/docs';
import { docsChangeCategories } from '../../tools/docs/docsChangeCategories';

const md = new Marked();

// one item per change, so each change posts to Slack when the PR merges
export async function GET(context) {
  const entries = await getDocsChanges();
  const items = await Promise.all(entries.map(async entry => {
    const label = docsChangeCategories.find(c => c.id === entry.data.category).label;
    return {
      title: entry.data.title,
      link: docsChangeUrl(entry.id),
      pubDate: entry.data.date,
      categories: [label],
      description: await md.parse(absolutizeLinks(entry.body ?? '')),
    };
  }));
  return rss({
    title: 'FusionAuth Docs Changelog',
    site: context.site,
    description: 'Changes to the FusionAuth docs, such as new guides, corrections, and moved pages.',
    items,
  });
}
