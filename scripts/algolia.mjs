#!/usr/bin/env node
// Deploys the Algolia crawler config for the fusionauth.io docs search from
// search/ in this repo. search/ is the source of truth: a merge to main runs
// `deploy`. See search/README.md.
//
//   scripts/algolia.mjs plan              show what deploy would change
//   scripts/algolia.mjs deploy            write search/ to the crawler
//   scripts/algolia.mjs reindex           crawl the site again, and wait until the crawl ends
//   scripts/algolia.mjs pull              copy the live crawler config into search/
//   scripts/algolia.mjs test-url <url>    show the records search/ makes for one page (changes nothing)
//
// Options:
//   --staging    use the staging crawler and the `Fusionauth Docs Staging` index
//                (plan, deploy, reindex, test-url). The config in search/ is
//                rewritten to write to the staging index.
//   --dir <path> read and write <path> instead of search/
//
// Credentials: CRAWLER_USER_ID and CRAWLER_API_KEY, from the Algolia crawler
// settings page.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PROD = { name: 'prod', index: 'Fusionauth Docs', crawlerId: '0cec3f3a-7f78-41f5-a77f-9975511092ce' };
const STAGING = { name: 'staging', index: 'Fusionauth Docs Staging', crawlerId: 'cd1f62e8-bfdd-4f84-8020-1c45cde1d87e' };

// Tests point these at a local mock server.
const CRAWLER_URL = process.env.ALGOLIA_TEST_CRAWLER_URL || 'https://crawler.algolia.com/api';
const POLL_MS = Number(process.env.ALGOLIA_TEST_POLL_MS || 0) || null;

// The crawler config holds the crawler's own Algolia write key. Never store or send it.
const IGNORED = ['apiKey'];

// ---------- API ----------

function crawlerApi() {
  const { CRAWLER_USER_ID: user, CRAWLER_API_KEY: key } = process.env;
  if (!user || !key) throw new Error('Set CRAWLER_USER_ID and CRAWLER_API_KEY (Algolia crawler settings page).');
  const auth = 'Basic ' + Buffer.from(`${user}:${key}`).toString('base64');
  return async (method, p, body) => {
    const res = await fetch(CRAWLER_URL + p, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${p} returned ${res.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- canonical form ----------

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
function toFiles(config) {
  const files = {};
  const split = (value, pathParts) => {
    if (Array.isArray(value)) return value.map((v, i) => split(v, [...pathParts, i]));
    if (value && typeof value === 'object') {
      if (value.__type === 'function') {
        const file = `crawler-functions/${pathParts.join('-')}.js`;
        files[file] = value.source.trimEnd() + '\n';
        return { __type: 'function', file };
      }
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, split(v, [...pathParts, k])]));
    }
    return value;
  };
  files['crawler.json'] = json(split(config, []));
  return files;
}

function readRepo(dir) {
  const join = (value) => {
    if (Array.isArray(value)) return value.map(join);
    if (value && typeof value === 'object') {
      if (value.__type === 'function') {
        return { __type: 'function', source: fs.readFileSync(path.join(dir, value.file), 'utf8').trimEnd() };
      }
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, join(v)]));
    }
    return value;
  };
  return join(JSON.parse(fs.readFileSync(path.join(dir, 'crawler.json'), 'utf8')));
}

// Points a prod config at the staging index. Fails if anything still names the
// prod index, so a staging deploy can never write to the prod index.
function forTarget(config, target) {
  if (target === PROD) return config;
  const swap = (value) => {
    if (Array.isArray(value)) return value.map(swap);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k === PROD.index ? target.index : k, swap(v)]));
    }
    return value === PROD.index ? target.index : value;
  };
  const out = swap(config);
  if (JSON.stringify(out).includes(`"${PROD.index}"`)) throw new Error(`The ${target.name} config still names the prod index.`);
  return out;
}

async function readLive(api, target) {
  const crawler = await api('GET', `/1/crawlers/${target.crawlerId}?withConfig=true`);
  return omit(crawler.config, IGNORED);
}

// Prints a git-style diff between two configs. Returns true if they differ.
function showDiff(from, to) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'algolia-'));
  for (const [name, config] of [['live', from], ['search', to]]) {
    for (const [file, text] of Object.entries(toFiles(config))) {
      fs.mkdirSync(path.dirname(path.join(tmp, name, file)), { recursive: true });
      fs.writeFileSync(path.join(tmp, name, file), text);
    }
  }
  const res = spawnSync('git', ['diff', '--no-index', '--no-color', 'live', 'search'], { cwd: tmp, encoding: 'utf8' });
  fs.rmSync(tmp, { recursive: true, force: true });
  if (res.status > 1) throw new Error(res.stderr);
  if (res.stdout) process.stdout.write(res.stdout);
  return res.status === 1;
}

// ---------- commands ----------

async function plan(target, dir, { write = false } = {}) {
  const api = crawlerApi();
  const live = await readLive(api, target);
  const wanted = forTarget(readRepo(dir), target);
  console.log(`${target.name}: comparing search/ with the live crawler config. Lines with - are live, lines with + come from search/:`);
  if (!showDiff(live, wanted)) {
    console.log(`${target.name}: the live crawler config matches search/. Nothing to deploy.`);
    return 0;
  }
  if (!write) {
    console.log(`\n${target.name}: deploy would make the changes above. Nothing changed.`);
    return 0;
  }
  // PATCH keeps the keys that the body leaves out, so the crawler keeps its apiKey.
  const { taskId } = await api('PATCH', `/1/crawlers/${target.crawlerId}/config`, wanted);
  for (let n = 0; (await api('GET', `/1/crawlers/${target.crawlerId}/tasks/${taskId}`)).pending; n++) {
    if (n === 120) throw new Error(`Crawler task ${taskId} did not finish in 2 minutes.`);
    await sleep(POLL_MS || 1000);
  }
  console.log(`\n${target.name}: deployed. The change reaches search results at the next crawl. To crawl now, run reindex.`);
  return 0;
}

async function reindex(target) {
  const api = crawlerApi();
  await api('POST', `/1/crawlers/${target.crawlerId}/reindex`);
  console.log(`${target.name}: crawl started. Search keeps serving the old records until the crawl ends.`);
  // The crawl runs on Algolia's side, so a failed status check doesn't stop
  // it. Retry a few failed checks in a row before giving up on the wait.
  let failures = 0;
  for (let n = 0; ; n++) {
    let crawler;
    try {
      crawler = await api('GET', `/1/crawlers/${target.crawlerId}`);
      failures = 0;
    } catch (err) {
      if (++failures === 5) throw err;
      console.log(`${target.name}: status check failed (${err.message}), retrying.`);
      await sleep(POLL_MS || 15000);
      continue;
    }
    if (!crawler.reindexing) {
      if (crawler.blocked) throw new Error(`${target.name}: the crawler blocked the crawl: ${JSON.stringify(crawler.blockingError)}`);
      console.log(`${target.name}: crawl ended at ${crawler.lastReindexEndedAt}.`);
      return 0;
    }
    if (n === 240) throw new Error(`${target.name}: the crawl did not end in 60 minutes.`);
    await sleep(POLL_MS || 15000);
  }
}

async function pull(dir) {
  const files = toFiles(await readLive(crawlerApi(), PROD));
  // Replace the old function files, so that a deleted function disappears from git too.
  fs.rmSync(path.join(dir, 'crawler-functions'), { recursive: true, force: true });
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  console.log(`prod: wrote ${Object.keys(files).length} files to ${path.relative(process.cwd(), dir) || '.'}`);
  return 0;
}

async function testUrl(target, dir, url) {
  const config = forTarget(readRepo(dir), target);
  const res = await crawlerApi()('POST', `/1/crawlers/${target.crawlerId}/test`, { url, config: { actions: config.actions } });
  console.log(JSON.stringify({ target: target.name, url, ...res }, null, 2));
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];
  let target = PROD;
  let dir = path.join(ROOT, 'search');
  const rest = [];
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--staging') target = STAGING;
    else if (argv[i] === '--dir') dir = path.resolve(argv[++i]);
    else rest.push(argv[i]);
  }
  switch (command) {
    case 'plan': return plan(target, dir);
    case 'deploy': return plan(target, dir, { write: true });
    case 'reindex': return reindex(target);
    case 'pull':
      if (target !== PROD) throw new Error('pull copies the prod config only.');
      return pull(dir);
    case 'test-url':
      if (!rest[0]) throw new Error('Usage: scripts/algolia.mjs test-url <url> [--staging]');
      return testUrl(target, dir, rest[0]);
    default:
      console.error('Usage: scripts/algolia.mjs plan|deploy|reindex|pull|test-url <url> [--staging] [--dir search]');
      return 2;
  }
}

main().then((code) => process.exit(code), (err) => {
  console.error(err.message);
  process.exit(1);
});
