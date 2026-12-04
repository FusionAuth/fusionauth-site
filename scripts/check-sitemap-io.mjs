#!/usr/bin/env node
/**
 * Checks astro/public/sitemap-io.xml, the hand-maintained list of fusionauth.io
 * pages that the marketing CRM serves, against the live site.
 *
 * The CRM publishes no page list, and the generated sitemap.xml includes this
 * file, so the script crawls the live site instead. The crawl starts at the home
 * page and at every URL in the file, so orphaned pages that nothing links to
 * still get checked. The crawl skips paths the Astro build serves (the top-level
 * entries of astro/src/pages) and the community forum, which is a separate app.
 *
 * Reports:
 *   - entries that return 404 or another error
 *   - entries that redirect, with the redirect target
 *   - entries that return 200 with a "not found" title (soft 404s)
 *   - entries marked noindex, or whose canonical URL is a different page
 *   - entries the Astro build already adds to sitemap.xml
 *   - live, indexable pages that the file leaves out, as <url> lines to paste in
 *   - links in the live /llms.txt that return an error, redirect, or show a "not found" page
 *
 * Exits 1 when the file needs changes, 0 when the file matches the site.
 *
 * Usage:
 *   node scripts/check-sitemap-io.mjs
 */
import { appendFileSync, readdirSync, readFileSync } from 'fs';

const ORIGIN = 'https://fusionauth.io';
const ROOT = new URL('..', import.meta.url);
const SITEMAP = 'astro/public/sitemap-io.xml';
const REPRODUCE = 'node scripts/check-sitemap-io.mjs';
const CONCURRENCY = 8;

// e.g. docs, blog, help; index is the home page, which the CRM serves
const astroRoutes = readdirSync(new URL('astro/src/pages/', ROOT))
  .filter(name => !/^[._]/.test(name))
  .map(name => name.replace(/\.[^.]+$/, ''))
  .filter(name => name !== 'index' && name !== '404');
const SKIP = new RegExp(`^/(${[...astroRoutes, 'community/forum', '_astro', 'cdn-cgi'].join('|')})(/|$)`);

const listed = [...readFileSync(new URL(SITEMAP, ROOT), 'utf-8').matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(m => new URL(m[1].trim()).pathname);
const listedSet = new Set(listed);

const toPath = href => {
  try {
    const url = new URL(href, ORIGIN);
    if (url.origin !== ORIGIN || SKIP.test(url.pathname) || /\.[a-z0-9]+$/i.test(url.pathname)) return null;
    return url.pathname;
  } catch {
    return null;
  }
};

const get = (path, redirect) => fetch(ORIGIN + path, {
  redirect,
  headers: { 'user-agent': 'fusionauth-site sitemap-io check' },
  signal: AbortSignal.timeout(30_000),
});

async function visit(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await get(path, 'manual');
      const isHtml = res.status === 200 && (res.headers.get('content-type') ?? '').includes('html');
      return { status: res.status, location: res.headers.get('location'), html: isHtml ? await res.text() : '' };
    } catch (e) {
      if (attempt === 3) return { status: 'error', error: e.cause?.message ?? e.message };
    }
  }
}

const results = new Map();
const queue = ['/', ...listed.filter(p => !SKIP.test(p))];
const seen = new Set(queue);
const enqueue = href => {
  const path = toPath(href);
  if (path && !seen.has(path)) {
    seen.add(path);
    queue.push(path);
  }
};

while (queue.length) {
  await Promise.all(queue.splice(0, CONCURRENCY).map(async path => {
    const page = await visit(path);
    results.set(path, page);
    if (page.location) enqueue(page.location);
    for (const [, href] of page.html.matchAll(/href=["']([^"'#]+)/g)) enqueue(href);
  }));
}

// the build checks llms.txt marketing links against this file; this checks every link in the deployed copy
const LLMS_TXT = '/llms.txt';
const llmsTxt = await get(LLMS_TXT, 'follow').then(res => (res.ok ? res.text() : ''), () => '');
const llmsPaths = [...new Set([...llmsTxt.matchAll(/\]\((https:\/\/fusionauth\.io[^)\s#]*)/g)].map(m => new URL(m[1]).pathname))];
// pages the crawl skips, such as docs, get visited for this check only, so they never count as missing
const crawled = new Set(results.keys());
const unvisited = llmsPaths.filter(p => !results.has(p));
while (unvisited.length) {
  await Promise.all(unvisited.splice(0, CONCURRENCY).map(async path => results.set(path, await visit(path))));
}

const problems = {
  broken: [],
  redirects: [],
  soft404: [],
  notIndexable: [],
  astro: listed.filter(p => SKIP.test(p)),
  missing: [],
  llms: llmsTxt ? [] : [`${LLMS_TXT} (could not be fetched)`],
};
for (const path of llmsPaths.sort()) {
  const page = results.get(path);
  const title = /<title[^>]*>([^<]*)/i.exec(page.html)?.[1].trim() ?? '';
  if (page.status === 'error') problems.llms.push(`${path} (request failed: ${page.error})`);
  else if (page.status >= 300 && page.status < 400) problems.llms.push(`${path} (redirects to ${new URL(page.location, ORIGIN).href})`);
  else if (page.status !== 200) problems.llms.push(`${path} (${page.status})`);
  else if (/\b404\b|not found/i.test(title)) problems.llms.push(`${path} (title "${title}")`);
}
for (const [path, page] of [...results].sort(([a], [b]) => a.localeCompare(b))) {
  const title = /<title[^>]*>([^<]*)/i.exec(page.html)?.[1].trim() ?? '';
  const robots = /<meta[^>]*name=["']robots["'][^>]*>/i.exec(page.html)?.[0] ?? '';
  const canonicalTag = /<link[^>]*rel=["']canonical["'][^>]*>/i.exec(page.html)?.[0] ?? '';
  const canonicalHref = /href=["']([^"']+)/.exec(canonicalTag)?.[1];
  const canonical = canonicalHref && new URL(canonicalHref, ORIGIN).href;
  const isSoft404 = page.status === 200 && /\b404\b|not found/i.test(title);
  const noindex = /noindex/i.test(robots);
  const canonicalElsewhere = canonical && canonical !== ORIGIN + path;

  if (!listedSet.has(path)) {
    if (crawled.has(path) && page.status === 200 && page.html && !isSoft404 && !noindex && !canonicalElsewhere) problems.missing.push(path);
  } else if (page.status === 'error') {
    problems.broken.push(`${path} (request failed: ${page.error})`);
  } else if (page.status >= 300 && page.status < 400) {
    // report where the redirect chain ends, e.g. /dev-tools/ -> /dev-tools -> /docs/dev-tools/
    const target = await get(path, 'follow').then(res => res.url, () => new URL(page.location, ORIGIN).href);
    problems.redirects.push(`${path} -> ${target}`);
  } else if (page.status !== 200) {
    problems.broken.push(`${path} (${page.status})`);
  } else if (isSoft404) {
    problems.soft404.push(`${path} (title "${title}")`);
  } else if (noindex) {
    problems.notIndexable.push(`${path} (noindex)`);
  } else if (canonicalElsewhere) {
    problems.notIndexable.push(`${path} (canonical ${canonical})`);
  }
}

const sections = [
  ['Entries that return an error', problems.broken, 'Remove these entries.'],
  ['Entries that redirect', problems.redirects, 'Replace each entry with the redirect target, or remove the entry when the target is already listed or belongs to the Astro build.'],
  ['Entries that return a "not found" page', problems.soft404, 'Remove these entries.'],
  ['Entries that search engines should not index', problems.notIndexable, 'Remove these entries.'],
  ['Entries the Astro build already generates', problems.astro, 'Remove these entries. The build adds Astro pages to sitemap.xml.'],
  [`Links in ${LLMS_TXT} that need changes`, problems.llms, 'Fix the source of each link: astro/src/data/llms-site-pages.md for marketing pages, astro/src/data/llms-highlights.json for highlighted docs pages, or astro/src/content/docs/index.mdx for the intro. A marketing page that moved also needs its sitemap-io.xml entry updated.'],
  ['Live pages missing from the file', problems.missing, 'Add these entries:'],
].filter(([, items]) => items.length);
const paste = problems.missing.map(p => `  <url><loc>${ORIGIN}${p}</loc></url>`).join('\n');

console.log(`Checked ${results.size} pages: ${listed.length} listed in ${SITEMAP}, ${llmsPaths.length} linked from ${LLMS_TXT}, the rest found by crawling.`);
for (const [heading, items, action] of sections) {
  console.log(`\n${heading}:\n${items.map(i => `  ${i}`).join('\n')}\n${action}`);
}
if (problems.missing.length) console.log(paste);
if (!sections.length) console.log(`${SITEMAP} matches the live site.`);
console.log(`\nTo reproduce this run locally, run this from the repo root:\n\n  ${REPRODUCE}`);

if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = sections.length ? [`## ${SITEMAP} needs changes`, ''] : [];
  for (const [heading, items, action] of sections) {
    lines.push(`### ${heading}`, '', ...items.map(i => `- \`${i}\``), '', action, '');
  }
  if (problems.missing.length) lines.push('```xml', paste, '```', '');
  lines.push('### Reproduce locally', '', 'Run this from the repo root:', '', '```bash', REPRODUCE, '```', '');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n'));
}

process.exit(sections.length ? 1 : 0);
