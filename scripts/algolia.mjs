#!/usr/bin/env node
// Copies the live Algolia search config for the fusionauth.io docs into algolia/,
// so git keeps a history of changes made in the Algolia dashboard. Read-only:
// this script never writes to Algolia. See algolia/README.md.
//
//   scripts/algolia.mjs pull [--dir algolia]
//
// The index settings, synonyms, and rules are read with the public search key
// from astro/src/config.ts. The crawler config needs CRAWLER_USER_ID and
// CRAWLER_API_KEY. Without them, the script leaves the crawler files as they are.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_ID = 'CEDVXLJPHK';

const INDEX = 'Fusionauth Docs';
const CRAWLER_ID = '0cec3f3a-7f78-41f5-a77f-9975511092ce';

// Tests point these at a local mock server.
const SEARCH_URL = process.env.ALGOLIA_TEST_SEARCH_URL || `https://${APP_ID}-dsn.algolia.net`;
const CRAWLER_URL = process.env.ALGOLIA_TEST_CRAWLER_URL || 'https://crawler.algolia.com/api';

// The settings response repeats the synonyms in a legacy `synonyms` key and
// adds a `version` counter. synonyms.json tracks the synonyms instead.
const SETTINGS_IGNORED = ['synonyms', 'version'];
// The crawler config holds the crawler's own Algolia write key. Never store it.
const CRAWLER_IGNORED = ['apiKey'];

function publicSearchKey() {
  const config = fs.readFileSync(path.join(ROOT, 'astro/src/config.ts'), 'utf8');
  const match = config.match(/apiKey:\s*'([^']+)'/);
  if (!match) throw new Error('No apiKey in astro/src/config.ts');
  return match[1];
}

async function get(url, headers, body) {
  const res = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${url} returned ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

// Sorted keys and two-space indentation, so that each change shows as a small diff.
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
  }
  return value;
}

const json = (value) => JSON.stringify(sortKeys(value), null, 2) + '\n';
const omit = (object, keys) => Object.fromEntries(Object.entries(object).filter(([k]) => !keys.includes(k)));

// Crawler functions come as { __type: 'function', source }. Each one goes to its
// own .js file, so that a change shows as a normal code diff.
function splitFunctions(value, pathParts, files) {
  if (Array.isArray(value)) return value.map((v, i) => splitFunctions(v, [...pathParts, i], files));
  if (value && typeof value === 'object') {
    if (value.__type === 'function') {
      const name = pathParts.join('-') + '.js';
      files[`crawler-functions/${name}`] = value.source.trimEnd() + '\n';
      return { __type: 'function', file: `crawler-functions/${name}` };
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, splitFunctions(v, [...pathParts, k], files)]));
  }
  return value;
}

async function searchAll(headers, kind) {
  const hits = [];
  for (let page = 0; ; page++) {
    const url = `${SEARCH_URL}/1/indexes/${encodeURIComponent(INDEX)}/${kind}/search`;
    const res = await get(url, headers, { query: '', page, hitsPerPage: 1000 });
    hits.push(...res.hits.map((h) => omit(h, ['_highlightResult'])));
    if (hits.length >= res.nbHits || res.hits.length === 0) {
      return hits.sort((a, b) => a.objectID.localeCompare(b.objectID));
    }
  }
}

async function pull(base) {
  const headers = { 'X-Algolia-Application-Id': APP_ID, 'X-Algolia-API-Key': process.env.ALGOLIA_READ_API_KEY || publicSearchKey() };
  const files = {};
  const settings = await get(`${SEARCH_URL}/1/indexes/${encodeURIComponent(INDEX)}/settings`, headers);
  files['index-settings.json'] = json(omit(settings, SETTINGS_IGNORED));
  files['synonyms.json'] = json(await searchAll(headers, 'synonyms'));
  files['rules.json'] = json(await searchAll(headers, 'rules'));

  const { CRAWLER_USER_ID: user, CRAWLER_API_KEY: key } = process.env;
  if (user && key) {
    const auth = { Authorization: 'Basic ' + Buffer.from(`${user}:${key}`).toString('base64') };
    const crawler = await get(`${CRAWLER_URL}/1/crawlers/${CRAWLER_ID}?withConfig=true`, auth);
    files['crawler.json'] = json(splitFunctions(omit(crawler.config, CRAWLER_IGNORED), [], files));
    // Replace the old function files, so that a deleted function disappears from git too.
    fs.rmSync(path.join(base, 'crawler-functions'), { recursive: true, force: true });
  } else {
    console.log(`Skipped the crawler config (set CRAWLER_USER_ID and CRAWLER_API_KEY to include it)`);
  }

  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(base, name)), { recursive: true });
    fs.writeFileSync(path.join(base, name), text);
  }
  console.log(`Wrote ${Object.keys(files).length} files to ${path.relative(process.cwd(), base) || '.'}`);
}

async function main() {
  const argv = process.argv.slice(2);
  let dir = path.join(ROOT, 'algolia');
  if (argv[1] === '--dir' && argv[2]) dir = path.resolve(argv[2]);
  if (argv[0] !== 'pull' || (argv.length > 1 && !(argv[1] === '--dir' && argv[2]))) {
    console.error('Usage: scripts/algolia.mjs pull [--dir algolia]');
    process.exit(2);
  }
  await pull(dir);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
