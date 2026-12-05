// UNTESTED DRAFT
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { clearRawTimerLeaks } from './plugins.mjs';
import { createRuntime } from './runtime.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-test-'));
after(() => {
  clearRawTimerLeaks();
  fs.rmSync(dir, { recursive: true, force: true });
});

function makeRuntime(name) {
  const runtime = createRuntime({ dbPath: path.join(dir, `${name}.sqlite`), seedItems: 20, drainTimeoutMs: 2000 });
  runtime.markBaseline();
  return runtime;
}

const post = (runtime, key) =>
  runtime.handle(
    new Request('http://x/orders', {
      method: 'POST',
      headers: key ? { 'idempotency-key': key } : {},
      body: '{}'
    })
  );

test('reads and writes work with the gate open, and a write needs an idempotency key', async () => {
  const runtime = makeRuntime('basic');
  assert.equal((await runtime.handle(new Request('http://x/items/1'))).status, 200);
  assert.equal((await runtime.handle(new Request('http://x/items/9999'))).status, 404);
  assert.equal((await post(runtime, 'k1')).status, 201);
  assert.equal((await post(runtime, 'k1')).status, 201);
  assert.equal((await post(runtime, null)).status, 400);
  runtime.close();
});

test('with the gate closed a write is refused and a read is served; with it open both are served', async () => {
  const runtime = makeRuntime('gate');
  runtime.controller.gate.closed = true;
  const write = await post(runtime, 'g1');
  assert.equal(write.status, 503);
  assert.equal(write.headers.get('retry-after'), '1');
  assert.equal((await runtime.handle(new Request('http://x/items/1'))).status, 200);
  runtime.controller.gate.closed = false;
  assert.equal((await post(runtime, 'g2')).status, 201);
  runtime.close();
});

test('a swap enabling and then disabling a well-behaved plugin leaves no handle behind', async () => {
  const runtime = makeRuntime('swap');
  const enabled = await runtime.swapTo(['well-behaved']);
  assert.equal(enabled.ok, true);
  assert.equal(enabled.handle_diff, 0);
  assert.equal((await runtime.handle(new Request('http://x/plugin/ping'))).status, 200);
  const disabled = await runtime.swapTo([]);
  assert.equal(disabled.ok, true);
  assert.equal(disabled.handle_diff, 0);
  assert.equal((await runtime.handle(new Request('http://x/plugin/ping'))).status, 404);
  runtime.close();
});

test('a raw setInterval outside the registrar is detected as a leftover handle', async () => {
  const runtime = makeRuntime('raw-timer');
  try {
    const enabled = await runtime.swapTo(['raw-timer']);
    assert.equal(enabled.ok, true);
    assert.ok(enabled.handle_diff >= 1, `expected raw-timer enable diff >= 1, got ${enabled.handle_diff}`);
    const disabled = await runtime.swapTo([]);
    assert.equal(disabled.ok, true);
    // Interval is not cleared by registrar.dispose, so the leftover stays visible vs baseline.
    assert.ok(disabled.vs_baseline >= 1 || disabled.handle_diff >= 1);
  } finally {
    clearRawTimerLeaks();
    runtime.close();
  }
});

test('a hook that throws synchronously three times disables the plugin and every order still succeeds', async () => {
  const runtime = makeRuntime('thrower');
  await runtime.swapTo(['sync-thrower']);
  for (let i = 0; i < 5; i += 1) assert.equal((await post(runtime, `t${i}`)).status, 201);
  const info = runtime.status().plugins.find((plugin) => plugin.name === 'sync-thrower');
  assert.equal(info.state, 'disabled');
  assert.equal(info.disabled_reason, 'repeated_failure');
  runtime.close();
});

test('the admin route reports status and refuses an unknown plugin name', async () => {
  const runtime = makeRuntime('admin');
  const status = await runtime.handle(new Request('http://x/admin/status'));
  assert.equal(status.status, 200);
  const bad = await runtime.handle(
    new Request('http://x/admin/swap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target: ['nope'] }) })
  );
  assert.equal(bad.status, 400);
  runtime.close();
});