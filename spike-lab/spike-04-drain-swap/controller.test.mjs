// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createController } from './controller.mjs';

function blockedApp() {
  let release;
  const blocker = new Promise((resolve) => {
    release = resolve;
  });
  return { release, app: { fetch: async () => { await blocker; return new Response('old'); } } };
}

test('swap waits for in-flight requests, flips the reference and reports the drain time', async () => {
  const { release, app: oldApp } = blockedApp();
  const newApp = { fetch: async () => new Response('new') };
  const controller = createController({ initialApp: oldApp, drainTimeoutMs: 2000 });
  const pending = controller.handle(new Request('http://x/a'));
  let flipped = false;
  const swapping = controller.swap({ build: async () => newApp, afterFlip: async () => { flipped = true; } });
  await sleep(50);
  assert.equal(flipped, false);
  release();
  await pending;
  const result = await swapping;
  assert.equal(result.ok, true);
  assert.ok(result.drain_ms >= 40);
  assert.equal(controller.state.app, newApp);
  assert.equal(await (await controller.handle(new Request('http://x/a'))).text(), 'new');
});

test('a drain over the timeout is reported as a failed drain, the gate reopens and the app is unchanged', async () => {
  const { release, app: oldApp } = blockedApp();
  const controller = createController({ initialApp: oldApp, drainTimeoutMs: 50 });
  const pending = controller.handle(new Request('http://x/a'));
  const result = await controller.swap({ build: async () => ({ fetch: async () => new Response('new') }) });
  assert.equal(result.ok, false);
  assert.equal(result.drained, false);
  assert.equal(controller.gate.closed, false);
  assert.equal(controller.state.app, oldApp);
  release();
  await pending;
});

test('with the gate closed a write returns 503 with Retry-After and a read is still served', async () => {
  const app = { fetch: async () => new Response('served') };
  const controller = createController({ initialApp: app });
  controller.gate.closed = true;
  const write = await controller.handle(new Request('http://x/orders', { method: 'POST' }));
  assert.equal(write.status, 503);
  assert.equal(write.headers.get('retry-after'), '1');
  const read = await controller.handle(new Request('http://x/items/1'));
  assert.equal(read.status, 200);
  controller.gate.closed = false;
  const open = await controller.handle(new Request('http://x/orders', { method: 'POST' }));
  assert.equal(open.status, 200);
});