// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { runLoad } from './loadgen.mjs';

const execFileAsync = promisify(execFile);
const loadgenPath = fileURLToPath(new URL('./loadgen.mjs', import.meta.url));

async function startServer({ delayMs = 0, failFirstWrite = false } = {}) {
  const stats = { reads: 0, writes: 0, inflight: 0, maxInflight: 0, keys: new Map() };
  const server = createServer((req, res) => {
    stats.inflight += 1;
    stats.maxInflight = Math.max(stats.maxInflight, stats.inflight);
    req.resume();
    const finish = (status, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end('{}');
      stats.inflight -= 1;
    };
    const respond = () => {
      if (req.url === '/slow') return;
      if (req.method === 'POST') {
        stats.writes += 1;
        const key = req.headers['idempotency-key'];
        const seen = (stats.keys.get(key) ?? 0) + 1;
        stats.keys.set(key, seen);
        if (failFirstWrite && seen === 1) return finish(503, { 'retry-after': '0' });
        return finish(200);
      }
      stats.reads += 1;
      return finish(200);
    };
    if (delayMs > 0) setTimeout(respond, delayMs);
    else respond();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    stats,
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  };
}

test('reaches at least 95% of 200 requests per second over 5 seconds with a read and write mix', async () => {
  const server = await startServer();
  try {
    const { outcomes, summary } = await runLoad({ url: server.url, rps: 200, seconds: 5, readRatio: 0.7 });
    assert.equal(summary.sent, 1000);
    assert.equal(outcomes.length, 1000);
    assert.ok(summary.achieved_pct >= 95, `achieved ${summary.achieved_pct}%`);
    const readShare = summary.reads / summary.sent;
    assert.ok(readShare > 0.6 && readShare < 0.8, `read share ${readShare}`);
    assert.equal(summary.failed_reads, 0);
    assert.equal(summary.failed_writes, 0);
    assert.ok(server.stats.reads + server.stats.writes >= 1000);
  } finally {
    await server.close();
  }
});

test('is open loop: slow responses do not slow the schedule', async () => {
  const server = await startServer({ delayMs: 300 });
  try {
    const { summary } = await runLoad({ url: server.url, rps: 100, seconds: 2 });
    assert.ok(summary.achieved_pct >= 95, `achieved ${summary.achieved_pct}%`);
    assert.ok(server.stats.maxInflight >= 20, `max in flight ${server.stats.maxInflight}`);
  } finally {
    await server.close();
  }
});

test('retries a write on 503 with the same idempotency key', async () => {
  const server = await startServer({ failFirstWrite: true });
  try {
    const { outcomes, summary } = await runLoad({
      url: server.url,
      rps: 50,
      seconds: 1,
      readRatio: 0,
      maxAttempts: 3
    });
    assert.ok(outcomes.every((outcome) => outcome.status === 200 && outcome.retries === 1));
    assert.equal(summary.write_retries_after_503, outcomes.length);
    assert.equal(server.stats.keys.size, outcomes.length);
    assert.ok([...server.stats.keys.values()].every((count) => count === 2));
  } finally {
    await server.close();
  }
});

test('with one attempt a 503 is recorded and not retried', async () => {
  const server = await startServer({ failFirstWrite: true });
  try {
    const { outcomes, summary } = await runLoad({
      url: server.url,
      rps: 20,
      seconds: 1,
      readRatio: 0,
      maxAttempts: 1
    });
    assert.ok(outcomes.every((outcome) => outcome.status === 503 && outcome.retries === 0));
    assert.equal(summary.failed_writes, outcomes.length);
  } finally {
    await server.close();
  }
});

test('a request that never answers is recorded as a timeout', async () => {
  const server = await startServer();
  try {
    const { outcomes } = await runLoad({
      url: server.url,
      rps: 5,
      seconds: 1,
      readRatio: 1,
      readPath: '/slow',
      timeoutMs: 100
    });
    assert.ok(outcomes.every((outcome) => outcome.status === null && outcome.error === 'timeout'));
  } finally {
    await server.close();
  }
});

test('an unreachable server is recorded as errors and does not throw', async () => {
  const server = await startServer();
  const { url } = server;
  await server.close();
  const { outcomes, summary } = await runLoad({ url, rps: 5, seconds: 1, readRatio: 1, timeoutMs: 500 });
  assert.ok(outcomes.every((outcome) => outcome.status === null && typeof outcome.error === 'string'));
  assert.equal(summary.failed_reads, outcomes.length);
});

test('works as a command-line tool and writes newline-delimited outcomes', async () => {
  const server = await startServer();
  try {
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'loadgen-test-')), 'outcomes.ndjson');
    const { stdout } = await execFileAsync(process.execPath, [
      loadgenPath,
      '--url',
      server.url,
      '--rps',
      '50',
      '--seconds',
      '1',
      '--read-ratio',
      '0.5',
      '--out',
      out
    ]);
    const summary = JSON.parse(stdout);
    assert.equal(summary.sent, 50);
    const lines = fs.readFileSync(out, 'utf8').trim().split('\n');
    assert.equal(lines.length, 50);
    assert.equal(JSON.parse(lines[0]).kind === 'read' || JSON.parse(lines[0]).kind === 'write', true);
  } finally {
    await server.close();
  }
});
