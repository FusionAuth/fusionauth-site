#!/usr/bin/env node
// WCAG 2.2 A/AA check with axe-core: light and dark mode, desktop and phone widths.
// usage: node a11y/check.mjs [--base URL] [--pages FILE] [--dist DIR]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const dist = resolve(args.dist ?? join(here, '..', 'dist'));
const pages = readFileSync(args.pages ?? join(here, 'pages.txt'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const MODES = [['light', 1440, 900], ['dark', 1440, 900], ['light', 390, 844], ['dark', 390, 844]];
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };

// static server for dist; clean URLs map to .html or index.html like production
async function serveDist() {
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

const local = args.base ? null : await serveDist();
const base = args.base ?? local.base;
const browser = await chromium.launch();
let failures = 0;
try {
  for (const [scheme, width, height] of MODES) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
    const page = await context.newPage();
    for (const path of pages) {
      const response = await page.goto(base + path, { waitUntil: 'networkidle' }).catch(() => null);
      if (!response?.ok()) { console.log(`FAIL ${path}: HTTP ${response?.status() ?? 'error'}`); failures++; continue; }
      await page.addScriptTag({ content: axeSource });
      const { violations } = await page.evaluate(tags => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
      for (const v of violations) {
        failures += v.nodes.length;
        console.log(`\n${path} [${scheme} ${width}px] ${v.id} (${v.impact}): ${v.help}\n  ${v.helpUrl}`);
        for (const node of v.nodes.slice(0, 5)) console.log(`  - ${node.target.join(' ')}: ${node.failureSummary?.split('\n')[1]?.trim() ?? ''}`);
        if (v.nodes.length > 5) console.log(`  ... and ${v.nodes.length - 5} more`);
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
  local?.server.close();
}
console.log(failures ? `\n${failures} accessibility issue(s) on ${pages.length} pages` : `\nno accessibility issues on ${pages.length} pages in light and dark mode`);
process.exit(failures ? 1 : 0);
