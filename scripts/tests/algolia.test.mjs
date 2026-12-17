// Tests scripts/algolia.mjs against a local mock of the Algolia crawler API,
// seeded with the real config in search/.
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
const SEED = path.join(ROOT, 'search');
const PROD_ID = '0cec3f3a-7f78-41f5-a77f-9975511092ce';
const STAGING_ID = 'cd1f62e8-bfdd-4f84-8020-1c45cde1d87e';
const SECRET = 'crawler-write-key-that-must-never-reach-git';
const AUTH = 'Basic ' + Buffer.from('crawler-user:crawler-key').toString('base64');

function seedConfig() {
  const join = (value) => {
    if (Array.isArray(value)) return value.map(join);
    if (value && typeof value === 'object') {
      if (value.__type === 'function') {
        return { __type: 'function', source: fs.readFileSync(path.join(SEED, value.file), 'utf8').trimEnd() };
      }
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, join(v)]));
    }
    return value;
  };
  return join(JSON.parse(fs.readFileSync(path.join(SEED, 'crawler.json'), 'utf8')));
}

// Keeps one live config per crawler, and applies PATCH the way Algolia does:
// keys in the body replace live keys, and keys the body leaves out stay.
function startMock({ staging } = {}) {
  const live = {
    [PROD_ID]: { ...seedConfig(), apiKey: SECRET },
    [STAGING_ID]: { ...(staging || seedConfig()), apiKey: SECRET },
  };
  const state = { live, writes: [], reindexPolls: 0 };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const send = (status, data) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      if (req.headers.authorization !== AUTH) return send(401, { message: 'bad credentials' });
      const p = new URL(req.url, 'http://mock').pathname;
      const m = p.match(/^\/api\/1\/crawlers\/([^/]+)(\/.*)?$/);
      if (!m || !live[m[1]]) return send(404, { message: `no mock for ${req.method} ${p}` });
      const [, id, sub = ''] = m;
      if (req.method !== 'GET') state.writes.push({ method: req.method, id, sub, body: raw ? JSON.parse(raw) : null });
      if (req.method === 'GET' && sub === '') {
        if (state.failNextPoll) {
          state.failNextPoll = false;
          return send(503, { message: 'temporarily unavailable' });
        }
        if (state.reindexPolls > 0) state.reindexPolls--;
        return send(200, { config: live[id], reindexing: state.reindexPolls > 0, blocked: false, lastReindexEndedAt: '2026-12-17T00:00:00Z' });
      }
      if (req.method === 'PATCH' && sub === '/config') {
        live[id] = { ...live[id], ...JSON.parse(raw) };
        return send(200, { taskId: 'task-1' });
      }
      if (req.method === 'GET' && sub === '/tasks/task-1') return send(200, { pending: false });
      if (req.method === 'POST' && sub === '/reindex') {
        state.reindexPolls = 3;
        state.failNextPoll = true;
        return send(200, { taskId: 'reindex-1' });
      }
      return send(404, { message: `no mock for ${req.method} ${p}` });
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, state, port: server.address().port })));
}

function run(port, args, extraEnv = {}) {
  const env = {
    PATH: process.env.PATH,
    ALGOLIA_TEST_CRAWLER_URL: `http://127.0.0.1:${port}/api`,
    ALGOLIA_TEST_POLL_MS: '1',
    CRAWLER_USER_ID: 'crawler-user',
    CRAWLER_API_KEY: 'crawler-key',
    ...extraEnv,
  };
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, ...args], { env }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, out: stdout + stderr });
    });
  });
}

const copySeed = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'search-test-'));
  fs.cpSync(SEED, dir, { recursive: true });
  return dir;
};

// Makes a small, real change to the docs record extractor.
function editExtractor(dir) {
  const file = path.join(dir, 'crawler-functions/actions-0-recordExtractor.js');
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes('lvl5:'), 'the docs extractor sets lvl5');
  fs.writeFileSync(file, text.replace('lvl5:', 'lvl5 /* test edit */:'));
}

test('plan and deploy change nothing when search/ matches live', async () => {
  const { server, state, port } = await startMock();
  const p = await run(port, ['plan']);
  const d = await run(port, ['deploy']);
  server.close();
  assert.equal(p.code, 0, p.out);
  assert.equal(d.code, 0, d.out);
  assert.match(d.out, /matches search\/\. Nothing to deploy/);
  assert.deepEqual(state.writes, []);
});

test('plan shows the diff and writes nothing; deploy writes it, keeps the crawler key, and then matches', async () => {
  const { server, state, port } = await startMock();
  const dir = copySeed();
  editExtractor(dir);
  const p = await run(port, ['plan', '--dir', dir]);
  assert.equal(p.code, 0, p.out);
  assert.match(p.out, /\+.*lvl5 \/\* test edit \*\//);
  assert.deepEqual(state.writes, []);

  const d = await run(port, ['deploy', '--dir', dir]);
  assert.equal(d.code, 0, d.out);
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0].method, 'PATCH');
  assert.equal(state.writes[0].id, PROD_ID);
  assert.ok(!JSON.stringify(state.writes[0].body).includes(SECRET), 'deploy must not send the crawler key');
  assert.equal(state.live[PROD_ID].apiKey, SECRET, 'the crawler keeps its key');

  const again = await run(port, ['plan', '--dir', dir]);
  server.close();
  assert.match(again.out, /matches search\/\. Nothing to deploy/);
});

test('--staging deploys to the staging crawler, with every index name pointed at the staging index', async () => {
  const { server, state, port } = await startMock({ staging: { actions: [] } });
  const d = await run(port, ['deploy', '--staging']);
  server.close();
  assert.equal(d.code, 0, d.out);
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0].id, STAGING_ID);
  const sent = JSON.stringify(state.writes[0].body);
  assert.ok(!sent.includes('"Fusionauth Docs"'), 'a staging deploy must not name the prod index');
  assert.ok(sent.includes('"Fusionauth Docs Staging"'));
  assert.deepEqual(state.live[PROD_ID], { ...seedConfig(), apiKey: SECRET }, 'prod is unchanged');
});

test('reindex starts a crawl and waits until it ends, through a failed status check', async () => {
  const { server, state, port } = await startMock();
  const r = await run(port, ['reindex']);
  server.close();
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(state.writes.map((w) => `${w.method} ${w.sub}`), ['POST /reindex']);
  assert.match(r.out, /status check failed .* retrying/);
  assert.match(r.out, /crawl ended at/);
});

test('pull writes the files in search/ and never the crawler key', async () => {
  const { server, port } = await startMock();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'search-test-'));
  const r = await run(port, ['pull', '--dir', dir]);
  server.close();
  assert.equal(r.code, 0, r.out);
  const list = (d) => fs.readdirSync(d, { recursive: true }).filter((f) => f !== 'README.md' && fs.statSync(path.join(d, f)).isFile()).sort();
  assert.deepEqual(list(dir), list(SEED));
  for (const f of list(SEED)) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.equal(text, fs.readFileSync(path.join(SEED, f), 'utf8'), f);
    assert.ok(!text.includes(SECRET));
  }
});

test('without credentials, the script fails with a clear message', async () => {
  const { server, port } = await startMock();
  const r = await run(port, ['plan'], { CRAWLER_USER_ID: '', CRAWLER_API_KEY: '' });
  server.close();
  assert.equal(r.code, 1);
  assert.match(r.out, /Set CRAWLER_USER_ID and CRAWLER_API_KEY/);
});
