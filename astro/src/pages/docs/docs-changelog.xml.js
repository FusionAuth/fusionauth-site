import rss from '@astrojs/rss';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { Marked } from 'marked';
import { absolutizeLinks, docsChangeUrl, getDocsChanges } from '../../tools/docs';
import { docsChangeCategories, docsChangeImpact } from '../../tools/docs/docsChangeCategories';

const md = new Marked();

// minutes, since some feed readers drop seconds
const SLOT_MS = 10 * 60 * 1000;

// entry id -> time the commit that added the entry landed on main; empty without full history
function mergeTimes() {
  const times = new Map();
  try {
    // a shallow clone reports every file as added in the newest commit
    if (execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() !== 'false') return times;
    const log = execFileSync('git', ['log', '--first-parent', '--diff-filter=A', '--format=%x00%cI', '--name-only', '--', 'src/content/docs-changes'], { encoding: 'utf8' });
    for (const commit of log.split('\0').slice(1)) {
      const [date, ...files] = commit.trim().split('\n').filter(Boolean);
      // newest first, so a re-added file keeps its first merge time
      for (const file of files) times.set(path.basename(file, path.extname(file)), new Date(date));
    }
  } catch {
    // no git, such as a build from a tarball
  }
  return times;
}

// one item per change, so each change posts to Slack when the PR merges
export async function GET(context) {
  const entries = await getDocsChanges();
  const items = await Promise.all(entries.map(async entry => {
    const label = docsChangeCategories.find(c => c.id === entry.data.category).label;
    // label joins the first paragraph, since Slack strips tags without adding a space
    const impact = entry.data.impact ? `${docsChangeImpact.label}. ` : '';
    return {
      title: entry.data.title,
      link: docsChangeUrl(entry.id),
      pubDate: entry.data.date,
      categories: entry.data.impact ? [label, docsChangeImpact.label] : [label],
      description: await md.parse(impact + absolutizeLinks((entry.body ?? '').trim())),
    };
  }));
  // Slack skips an item that isn't newer than the last one it posted, so entries that share a date
  // get 10-minute slots in merge order; a merge only adds slots, so posted items keep their dates
  const merged = mergeTimes();
  const sameDay = new Map();
  for (const [i, entry] of entries.entries()) {
    const day = entry.data.date.valueOf();
    if (!sameDay.has(day)) sameDay.set(day, []);
    sameDay.get(day).push({ i, time: merged.get(entry.id)?.valueOf() ?? Infinity });
  }
  for (const [day, slots] of sameDay) {
    slots.sort((a, b) => a.time - b.time || entries[a.i].id.localeCompare(entries[b.i].id));
    slots.forEach(({ i }, slot) => {
      items[i].pubDate = new Date(day + slot * SLOT_MS);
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
