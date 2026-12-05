// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { createLagMonitor } from './lagmon.mjs';

function busyWait(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // hold the event loop on purpose
  }
}

test('sees a 100 ms synchronous stall', async () => {
  const monitor = createLagMonitor();
  monitor.start();
  await sleep(50);
  busyWait(100);
  await sleep(50);
  const result = monitor.stop();
  assert.ok(result.max_ms >= 90, `max_ms was ${result.max_ms}`);
});

test('an idle loop has a p99 below 20 ms', async () => {
  const monitor = createLagMonitor();
  monitor.start();
  await sleep(500);
  const result = monitor.stop();
  assert.ok(result.p99_ms < 20, `p99_ms was ${result.p99_ms}`);
});

test('stop returns four finite numbers and stop before start throws', async () => {
  const monitor = createLagMonitor();
  assert.throws(() => monitor.stop());
  monitor.start();
  await sleep(30);
  const result = monitor.stop();
  assert.deepEqual(Object.keys(result).sort(), ['max_ms', 'p50_ms', 'p95_ms', 'p99_ms']);
  for (const value of Object.values(result)) assert.ok(Number.isFinite(value));
});
