// UNTESTED DRAFT: created by Cursor from the plan, then run and fixed minimally.
// Tests use an injected fake fetch and a fake DNS resolver. No network is used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Any accidental use of the real network in these tests is a failure.
globalThis.fetch = () => {
  throw new Error('network is not allowed in tests');
};

const {
  classifyHttp,
  httpCheck,
  makeContext,
  checkCandidate,
  scoreShortlist,
  renderAvailability,
} = await import('./check-availability.mjs');

function res(status, headers = {}) {
  return {
    status,
    headers: { get: (k) => headers[String(k).toLowerCase()] ?? null },
    body: null,
  };
}

function nxdomain() {
  const e = new Error('queryNs ENOTFOUND');
  e.code = 'ENOTFOUND';
  return e;
}

function build(routes, resolveNs) {
  const calls = [];
  const sleeps = [];
  const ctx = makeContext({
    fetch: async (url) => {
      calls.push(url);
      const r = routes(url);
      if (r instanceof Error) throw r;
      return r;
    },
    resolveNs: resolveNs ?? (async () => { throw nxdomain(); }),
    sleep: async (ms) => { sleeps.push(ms); },
    delayMs: 0,
  });
  return { ctx, calls, sleeps };
}

test('classifyHttp maps statuses to cells', () => {
  assert.deepEqual(classifyHttp(404), { state: 'free' });
  assert.deepEqual(classifyHttp(200), { state: 'taken' });
  assert.deepEqual(classifyHttp(403), { state: 'unknown', reason: 'rate limited' });
  assert.deepEqual(classifyHttp(429), { state: 'unknown', reason: 'rate limited' });
  assert.equal(classifyHttp(500).state, 'unknown');
  assert.match(classifyHttp(500).reason, /HTTP 500/);
});

test('a network error is not run and never free', async () => {
  const { ctx } = build(() => Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } }));
  const cell = await httpCheck('https://registry.npmjs.org/acme', ctx);
  assert.equal(cell.state, 'not run');
  assert.notEqual(cell.state, 'free');
  assert.match(cell.reason, /ECONNREFUSED/);
});

test('a timeout is not run', async () => {
  const { ctx } = build(() => Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
  const cell = await httpCheck('https://registry.npmjs.org/acme', ctx);
  assert.equal(cell.state, 'not run');
  assert.match(cell.reason, /timeout/);
});

test('a rate limit with a short Retry-After waits once and retries', async () => {
  let n = 0;
  const { ctx, sleeps } = build(() => (++n === 1 ? res(429, { 'retry-after': '2' }) : res(404)));
  const cell = await httpCheck('https://api.github.com/users/acme', ctx);
  assert.deepEqual(cell, { state: 'free' });
  assert.deepEqual(sleeps, [2000]);
  assert.equal(n, 2);
});

test('a rate limit with no usable wait stays unknown after one request', async () => {
  let n = 0;
  const { ctx, sleeps } = build(() => { n++; return res(429); });
  const cell = await httpCheck('https://api.github.com/users/acme', ctx);
  assert.equal(cell.state, 'unknown');
  assert.equal(n, 1);
  assert.deepEqual(sleeps, []);
});

test('a rate limit with a very long wait is not waited for', async () => {
  let n = 0;
  const { ctx, sleeps } = build(() => { n++; return res(429, { 'retry-after': '3600' }); });
  const cell = await httpCheck('https://api.github.com/users/acme', ctx);
  assert.equal(cell.state, 'unknown');
  assert.equal(n, 1);
  assert.deepEqual(sleeps, []);
});

test('checkCandidate reports every kind of cell', async () => {
  const routes = (url) => {
    if (url === 'https://registry.npmjs.org/acme') return res(404);
    if (url === 'https://registry.npmjs.org/@acme%2Fcli') return res(404);
    if (url === 'https://api.github.com/users/acme') return res(200);
    if (url === 'https://rdap.org/domain/acme.dev') return res(404);
    if (url === 'https://rdap.org/domain/acme.com') return res(200);
    if (url === 'https://rdap.org/domain/acme.io') return res(404);
    if (url === 'https://rdap.org/domain/acme.org') return res(429);
    if (url === 'https://pypi.org/pypi/acme/json') return res(429);
    if (url === 'https://crates.io/api/v1/crates/acme') {
      return Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    }
    throw new Error(`unexpected url ${url}`);
  };
  const { ctx } = build(routes, async (d) => {
    if (d === 'acme.io') return ['ns1.example.net'];
    throw nxdomain();
  });
  const { name, cells } = await checkCandidate('acme', ctx);
  assert.equal(name, 'acme');
  assert.equal(cells.npm.state, 'free');
  assert.equal(cells.npmScope.state, 'free');
  assert.equal(cells.github.state, 'taken');
  assert.equal(cells.dev.state, 'free');
  assert.equal(cells.com.state, 'taken');
  assert.equal(cells.io.state, 'unknown');
  assert.match(cells.io.reason, /conflict/);
  assert.equal(cells.org.state, 'unknown');
  assert.match(cells.org.reason, /rate limited/);
  assert.equal(cells.pypi.state, 'unknown');
  assert.equal(cells.crates.state, 'not run');
});

test('name servers answering while RDAP is unavailable counts as taken', async () => {
  const routes = (url) => {
    if (url.startsWith('https://rdap.org/')) return res(500);
    return res(404);
  };
  const { ctx } = build(routes, async () => ['ns1.example.net']);
  const { cells } = await checkCandidate('acme', ctx);
  assert.equal(cells.dev.state, 'taken');
});

test('an invalid candidate name is rejected before any request', async () => {
  const { ctx, calls } = build(() => res(404));
  await assert.rejects(() => checkCandidate('bad name/../x', ctx));
  assert.equal(calls.length, 0);
});

test('shortlist scores free cells, breaks ties by list order, never includes the proposed name', () => {
  const free = { state: 'free' };
  const taken = { state: 'taken' };
  const mk = (name, k) => ({
    name,
    cells: {
      npm: k >= 1 ? free : taken,
      github: k >= 2 ? free : taken,
      dev: k >= 3 ? free : taken,
      com: k >= 4 ? free : taken,
    },
  });
  const results = [mk('prop', 4), mk('a', 1), mk('b', 4), mk('c', 4), mk('d', 2), mk('e', 2), mk('f', 3), mk('g', 0)];
  const list = scoreShortlist(results, 'prop');
  assert.deepEqual(list.map((r) => r.name), ['b', 'c', 'f', 'd', 'e']);
  assert.deepEqual(list.map((r) => r.score), [4, 4, 3, 2, 2]);
  assert.ok(!list.some((r) => r.name === 'prop'));
});

test('unknown and not run cells do not score', () => {
  const results = [
    { name: 'prop', cells: {} },
    { name: 'a', cells: { npm: { state: 'unknown' }, github: { state: 'not run' }, dev: { state: 'free' }, com: { state: 'taken' } } },
  ];
  assert.equal(scoreShortlist(results, 'prop')[0].score, 1);
});

test('the report shows the proposed name in every cell, flags taken cells, and carries the disclaimer', () => {
  const results = [
    {
      name: 'acme',
      cells: {
        npm: { state: 'free' }, npmScope: { state: 'free' }, github: { state: 'taken' },
        dev: { state: 'free' }, com: { state: 'unknown', reason: 'rate limited' },
        io: { state: 'not run', reason: 'network error (timeout)' }, org: { state: 'free' },
        pypi: { state: 'free' }, crates: { state: 'free' },
      },
    },
  ];
  const md = renderAvailability({
    results, proposed: 'acme', shortlist: [], runAt: '2026-12-01T10:00:00.000Z', subset: false,
  });
  assert.match(md, /Indicative only, not a trademark search/);
  assert.match(md, /2026-12-01T10:00:00\.000Z/);
  assert.match(md, /acme/);
  assert.match(md, /TAKEN/);
  assert.match(md, /GitHub/);
  assert.match(md, /not run \(network error \(timeout\)\)/);
  assert.match(md, /unknown \(rate limited\)/);
});

test('candidates.json has the proposed name first and exactly 15 names, without the rejected ones', async () => {
  const c = JSON.parse(await readFile(new URL('./candidates.json', import.meta.url), 'utf8'));
  assert.equal(c.candidates.length, 15);
  assert.equal(c.candidates[0], c.proposed);
  assert.equal(new Set(c.candidates).size, 15);
  for (const n of c.candidates) assert.match(n, /^[a-z0-9-]+$/);
  for (const rejected of ['stallwork', 'kernmart', 'carthaus', 'stallkit']) {
    assert.ok(!c.candidates.includes(rejected));
  }
});
