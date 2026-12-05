// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlugin } from '../../lib-sdk/loader.mjs';
import { createFixture } from '../../lib-sdk/test-fixture.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url));

test('hello subscribes to ping and emits pong', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir, host, auditStore, transport });
  assert.equal(loaded.state, 'active');
  await host.emitExternal('ping', { n: 7 });
  const pong = host.emitted.find((event) => event.name === 'pong');
  assert.deepEqual(pong?.payload, { n: 7 });
  assert.equal(auditStore.rows().length, 0);
});