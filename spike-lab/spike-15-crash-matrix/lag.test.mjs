// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLagMonitor } from '../lib/lagmon.mjs';

test('the event-loop lag is reported in milliseconds, not nanoseconds', async () => {
  const monitor = createLagMonitor();
  monitor.start();
  const until = Date.now() + 120;
  while (Date.now() < until) {
    // busy loop to stall the event loop
  }
  await new Promise((resolve) => setTimeout(resolve, 50));
  const lag = monitor.stop();
  assert.ok(lag.max_ms >= 90, `max ${lag.max_ms} ms should show the 120 ms stall`);
  assert.ok(lag.max_ms < 5000, `max ${lag.max_ms} looks like nanoseconds`);
  assert.ok(lag.p99_ms <= lag.max_ms);
});