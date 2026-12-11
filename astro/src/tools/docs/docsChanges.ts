import { getCollection, type CollectionEntry } from 'astro:content';

export type DocsChange = CollectionEntry<'docs-changes'>;

export const DOCS_CHANGELOG_PATH = '/docs/docs-changelog';

// scripts/get-changed-pages.mjs builds the same anchor; change both together
export const docsChangeAnchor = (id: string) => `change-${id}`;

export const docsChangeUrl = (id: string) =>
  new URL(`${DOCS_CHANGELOG_PATH}#${docsChangeAnchor(id)}`, import.meta.env.SITE).href;

// weeks start on Monday, in UTC like the front matter dates
export function weekStart(date: Date): Date {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

// day-month-year, like the dates that ReleaseNotes shows
const longDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

// newest first; same-day entries sort by title so the order is stable across builds
export async function getDocsChanges(): Promise<DocsChange[]> {
  const entries = await getCollection('docs-changes');
  return entries.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || a.data.title.localeCompare(b.data.title));
}

export interface DocsChangeWeek {
  id: string;
  title: string;
  lastUpdated: Date;
  entries: DocsChange[];
}

export async function getDocsChangeWeeks(): Promise<DocsChangeWeek[]> {
  const weeks = new Map<string, DocsChangeWeek>();
  for (const entry of await getDocsChanges()) {
    const start = weekStart(entry.data.date);
    const id = isoDate(start);
    if (!weeks.has(id)) {
      weeks.set(id, { id, title: `Week of ${longDate(start)}`, lastUpdated: entry.data.date, entries: [] });
    }
    weeks.get(id)!.entries.push(entry);
  }
  return [...weeks.values()];
}
