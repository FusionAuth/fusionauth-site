// Tests scripts/algolia.mjs against a local mock of the Algolia search and
// crawler APIs, seeded with the real config in algolia/.
//
//   node --test scripts/tests/algolia.test.mjs

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(ROOT, 'scripts/algolia.mjs');
const SEED = path.join(ROOT, 'algolia');
const INDEX = 'Fusionauth Docs';
const CRAWLER_ID = '0cec3f3a-7f78-41f5-a77f-9975511092ce';
const CRAWLER_SECRET = 'crawler-write-key-that-must-never-reach-git';
const CRAWLER_AUTH = 'Basic ' + Buffer.from('crawler-user:crawler-key').toString('base64');

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(SEED, name), 'utf8'));

function withSources(value) {
  if (Array.isArray(value)) return value.map(withSources);
  if (value && typeof value === 'object') {
    if (value.__type === 'function') {
      return { __type: 'function', source: fs.readFileSync(path.join(SEED, value.file), 'utf8').trimEnd() };
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withSources(v)]));
  }
  return value;
}

// Answers the read endpoints the script uses. Responses include the extra
// fields the real API returns, so the tests prove that pull strips them.
function startMock() {
  const synonyms = readJson('synonyms.json');
  const settings = { ...readJson('index-settings.json'), version: 7, synonyms: synonyms.map((s) => s.synonyms) };
  const lists = { synonyms, rules: readJson('rules.json') };
  const crawler = { ...withSources(readJson('crawler.json')), apiKey: CRAWLER_SECRET };
  const requests = [];

  const server = http.createServer((req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    const p = decodeURIComponent(new URL(req.url, 'http://mock').pathname);
    requests.push(`${req.method} ${p}`);
    if (p.startsWith('/api/')) {
      if (req.headers.authorization !== CRAWLER_AUTH) return send(401, { message: 'bad crawler credentials' });
      if (req.method === 'GET' && p === `/api/1/crawlers/${CRAWLER_ID}`) return send(200, { config: crawler });
      return send(404, { message: `no mock for ${req.method} ${p}` });
    }
    const base = `/1/indexes/${INDEX}`;
    if (req.method === 'GET' && p === `${base}/settings`) return send(200, settings);
    for (const kind of ['synonyms', 'rules']) {
      if (req.method === 'POST' && p === `${base}/${kind}/search`) {
        const hits = lists[kind].map((h) => ({ ...h, _highlightResult: { objectID: { value: h.objectID } } }));
        return send(200, { hits, nbHits: hits.length });
      }
    }
    return send(404, { message: `no mock for ${req.method} ${p}` });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, requests, port: server.address().port })));
}

function pull(dir, port, extraEnv = {}) {
  const env = {
    PATH: process.env.PATH,
    ALGOLIA_TEST_SEARCH_URL: `http://127.0.0.1:${port}`,
    ALGOLIA_TEST_CRAWLER_URL: `http://127.0.0.1:${port}/api`,
    ALGOLIA_READ_API_KEY: 'search-key',
    CRAWLER_USER_ID: 'crawler-user',
    CRAWLER_API_KEY: 'crawler-key',
    ...extraEnv,
  };
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, 'pull', '--dir', dir], { env }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, out: stdout + stderr });
    });
  });
}

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'algolia-test-'));
const listFiles = (dir) =>
  fs.readdirSync(dir, { recursive: true }).filter((f) => f !== 'README.md' && fs.statSync(path.join(dir, f)).isFile()).sort();

test('pull writes the same files as algolia/, without the noise or the crawler key', async () => {
  const { server, requests, port } = await startMock();
  const dir = tmpDir();
  const r = await pull(dir, port);
  server.close();
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(listFiles(dir), listFiles(SEED));
  for (const f of listFiles(SEED)) {
    assert.equal(fs.readFileSync(path.join(dir, f), 'utf8'), fs.readFileSync(path.join(SEED, f), 'utf8'), f);
  }
  const all = listFiles(SEED).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
  assert.ok(!all.includes(CRAWLER_SECRET), 'the crawler write key must not reach git');
  assert.ok(!all.includes('_highlightResult'));
  // Only reads: GETs, and the POSTs that search synonyms and rules.
  assert.ok(requests.every((q) => q.startsWith('GET ') || q.endsWith('/search')), requests.join('\n'));
});

test('pull removes a crawler function file that no longer exists in Algolia', async () => {
  const { server, port } = await startMock();
  const dir = tmpDir();
  const stale = path.join(dir, 'crawler-functions/actions-9-recordExtractor.js');
  fs.mkdirSync(path.dirname(stale), { recursive: true });
  fs.writeFileSync(stale, '() => []\n');
  const r = await pull(dir, port);
  server.close();
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(stale));
});

test('without crawler credentials, pull updates the index files and keeps the crawler files', async () => {
  const { server, port } = await startMock();
  const dir = tmpDir();
  fs.cpSync(SEED, dir, { recursive: true, filter: (src) => !src.endsWith('README.md') });
  fs.writeFileSync(path.join(dir, 'synonyms.json'), '[]\n');
  const r = await pull(dir, port, { CRAWLER_USER_ID: '', CRAWLER_API_KEY: '' });
  server.close();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Skipped the crawler config/);
  assert.deepEqual(listFiles(dir), listFiles(SEED));
  for (const f of listFiles(SEED)) {
    assert.equal(fs.readFileSync(path.join(dir, f), 'utf8'), fs.readFileSync(path.join(SEED, f), 'utf8'), f);
  }
});
