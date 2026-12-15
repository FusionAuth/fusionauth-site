#!/usr/bin/env node
// WCAG 2.2 A/AA check with axe-core, in light and dark mode at desktop and phone widths.
// usage: node a11y/check.mjs (--all | --changed | <path>...) [--max-pages N] [--workers N] [--modes LIST] [--base URL] [--dist DIR] [--json FILE]
import { createServer } from 'node:http';
import { readFile, stat, readdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join, resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const MODES = { 'light-desktop': ['light', 1440, 900], 'dark-desktop': ['dark', 1440, 900], 'light-phone': ['light', 390, 844], 'dark-phone': ['dark', 390, 844] };
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// third-party widgets the site can't fix; report their issues to the vendor (Kapa's AI chat, Scalar's API explorer)
const EXCLUDE = [['#kapa-widget-container'], ['#api-explorer']];
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };

function parseArgs(argv) {
  const opts = { paths: [], maxPages: 40, workers: 4, modes: Object.keys(MODES) };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i], next = () => argv[++i];
    if (arg === '--all') opts.all = true;
    else if (arg === '--changed') opts.changed = true;
    else if (arg === '--max-pages') opts.maxPages = Number(next());
    else if (arg === '--workers') opts.workers = Number(next());
    else if (arg === '--modes') opts.modes = next().split(',');
    else if (arg === '--base') opts.base = next();
    else if (arg === '--dist') opts.dist = next();
    else if (arg === '--json') opts.json = next();
    else if (arg.startsWith('--')) throw new Error(`Unknown option ${arg}. Pass --all, --changed, or page paths such as /docs/apis/users/create.`);
    else opts.paths.push(arg.startsWith('/') ? arg : `/${arg}`);
  }
  const unknown = opts.modes.filter(m => !MODES[m]);
  if (unknown.length) throw new Error(`Unknown mode ${unknown.join(', ')}. Use ${Object.keys(MODES).join(', ')}.`);
  if ([opts.all, opts.changed, opts.paths.length > 0].filter(Boolean).length !== 1) {
    throw new Error('Pass exactly one of --all, --changed, or page paths such as /docs/apis/users/create.');
  }
  return opts;
}

// every built page, as the URL path the site serves
async function allPages(dist) {
  const pages = [];
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.name.endsWith('.html')) {
        const url = '/' + relative(dist, path).split(sep).join('/').replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
        pages.push(url.length > 1 ? url.replace(/\/$/, '') : url);
      }
    }
  };
  await walk(dist);
  return [...new Set(pages)].sort();
}

// pages the PR affects, from the same dependency walk the preview comment uses; edited pages come first
function changedPages(maxPages) {
  const out = execFileSync('node', [join(here, '..', '..', 'scripts', 'get-changed-pages.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const rows = out.trim().split('\n').filter(Boolean).map(line => line.split('\t'));
  const pages = [...new Set(rows.map(([url]) => url.replace(/#.*$/, '')))];
  if (pages.length > maxPages) {
    console.log(`The change affects ${pages.length} pages; checking the first ${maxPages} (edited pages first). Pass --max-pages to check more, or --all for every page.`);
    return pages.slice(0, maxPages);
  }
  return pages;
}

// static server for dist; clean URLs map to .html or index.html like production
async function serveDist(dist) {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    for (const candidate of [path, `${path}.html`, join(path, 'index.html')]) {
      const file = join(dist, candidate);
      if (!file.startsWith(dist)) break;
      if ((await stat(file).catch(() => null))?.isFile()) {
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
        return res.end(await readFile(file));
      }
    }
    res.writeHead(404).end();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function checkPage(context, base, path, axeSource) {
  const page = await context.newPage();
  try {
    const response = await page.goto(base + path, { waitUntil: 'networkidle' }).catch(() => null);
    if (!response?.ok()) return { error: `HTTP ${response?.status() ?? 'error'}` };
    await page.addScriptTag({ content: axeSource });
    const { violations } = await page.evaluate(([tags, exclude]) => window.axe.run({ exclude }, { runOnly: { type: 'tag', values: tags } }), [TAGS, EXCLUDE]);
    return { violations };
  } finally {
    await page.close();
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const dist = resolve(opts.dist ?? join(here, '..', 'dist'));
  const pages = opts.all ? await allPages(dist) : opts.changed ? changedPages(opts.maxPages) : opts.paths;
  if (!pages.length) {
    console.log('No pages to check.');
    return 0;
  }
  console.log(`Checking ${pages.length} page(s) in ${opts.modes.join(', ')} with ${opts.workers} worker(s).`);

  const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  const local = opts.base ? null : await serveDist(dist);
  const base = opts.base ?? local.base;
  // CI sets A11Y_BROWSER_CHANNEL=chrome to use the runner's preinstalled Chrome, skipping the browser download
  const channel = process.env.A11Y_BROWSER_CHANNEL;
  const browser = await chromium.launch(channel ? { channel } : {});
  const results = [];
  try {
    for (const mode of opts.modes) {
      const [scheme, width, height] = MODES[mode];
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
      let next = 0, done = 0;
      const worker = async () => {
        while (next < pages.length) {
          const path = pages[next++];
          results.push({ path, mode, ...await checkPage(context, base, path, axeSource) });
          if (++done % 100 === 0) console.log(`  ${mode}: ${done}/${pages.length}`);
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, opts.workers) }, worker));
      await context.close();
    }
  } finally {
    await browser.close();
    local?.server.close();
  }

  // per-page details, then one summary per rule across pages
  let issues = 0;
  const rules = new Map();
  for (const { path, mode, error, violations = [] } of results.sort((a, b) => a.path.localeCompare(b.path) || a.mode.localeCompare(b.mode))) {
    if (error) {
      issues++;
      console.log(`\nFAIL ${path} [${mode}]: ${error}`);
      continue;
    }
    for (const v of violations) {
      issues += v.nodes.length;
      console.log(`\n${path} [${mode}] ${v.id} (${v.impact}): ${v.help}\n  ${v.helpUrl}`);
      for (const node of v.nodes.slice(0, 5)) console.log(`  - ${node.target.join(' ')}: ${node.failureSummary?.split('\n')[1]?.trim() ?? ''}`);
      if (v.nodes.length > 5) console.log(`  ... and ${v.nodes.length - 5} more`);
      const rule = rules.get(v.id) ?? { id: v.id, impact: v.impact, help: v.help, nodes: 0, pages: new Set() };
      rule.nodes += v.nodes.length;
      rule.pages.add(path);
      rules.set(v.id, rule);
    }
  }

  if (rules.size) {
    console.log('\nSummary by rule:');
    for (const rule of [...rules.values()].sort((a, b) => b.pages.size - a.pages.size)) {
      const sample = [...rule.pages].slice(0, 3).join(', ');
      console.log(`  ${rule.id} (${rule.impact}): ${rule.nodes} element(s) on ${rule.pages.size} page(s), such as ${sample}`);
    }
  }
  if (opts.json) {
    await writeFile(opts.json, JSON.stringify({ pages: pages.length, modes: opts.modes, issues, results }, null, 2));
    console.log(`\nWrote ${opts.json}`);
  }
  console.log(issues ? `\n${issues} accessibility issue(s) on ${pages.length} page(s)` : `\nNo accessibility issues on ${pages.length} page(s) in ${opts.modes.join(', ')}`);
  return issues ? 1 : 0;
}

main().then(code => process.exit(code), (error) => {
  console.error(error.message);
  process.exit(2);
});
