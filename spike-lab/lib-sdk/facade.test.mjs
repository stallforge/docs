// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadPlugin, unloadPlugin } from './loader.mjs';
import { createFixture } from './test-fixture.mjs';

function makePlugin({ capabilities = [], extra = {}, source = 'export default { register() {} };' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdk-plugin-'));
  const manifest = {
    name: 'probe-plugin',
    version: '0.1.0',
    sdk: '^0.1.0',
    type: 'example',
    entry: 'index.mjs',
    capabilities,
    ...extra
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(dir, 'index.mjs'), source);
  return dir;
}

test('a declared area works and an undeclared area is denied and audited once', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: makePlugin({ capabilities: ['events:emit'] }), host, auditStore, transport });
  assert.equal(loaded.state, 'active');
  const { sdk } = loaded.plugin;
  assert.deepEqual(await sdk.events.emit('thing.happened', { a: 1 }), { delivered: 0 });
  assert.equal(host.emitted.length, 1);
  await assert.rejects(
    async () => sdk.data.get('items', 'x'),
    (error) => error.code === 'capability_denied' && error.capability === 'data:own'
  );
  const rows = auditStore.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].plugin, 'probe-plugin');
  assert.equal(rows[0].capability, 'data:own');
  assert.equal(rows[0].outcome, 'denied');
});

test('an undeclared method inside a declared area is denied with the capability that grants it', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: makePlugin({ capabilities: ['events:emit'] }), host, auditStore, transport });
  await assert.rejects(
    async () => loaded.plugin.sdk.events.on('thing.happened', 'handler'),
    (error) => error.code === 'capability_denied' && error.capability === 'events:subscribe'
  );
  assert.equal(auditStore.rows().length, 1);
});

test('the logger needs no capability', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: makePlugin(), host, auditStore, transport });
  assert.equal(await loaded.plugin.sdk.logger.info('hello', { a: 1 }), null);
  assert.equal(host.logs.length, 1);
  assert.equal(auditStore.rows().length, 0);
});

test('the facade cannot be changed by the plugin', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: makePlugin(), host, auditStore, transport });
  assert.throws(() => {
    loaded.plugin.sdk.extra = 1;
  }, TypeError);
});

test('a bad manifest is refused and nothing is attached', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: makePlugin({ extra: { name: 'Bad Name' } }), host, auditStore, transport });
  assert.equal(loaded.state, 'refused');
  assert.ok(loaded.errors.length > 0);
  await assert.rejects(() => host.callHandler('Bad Name', 'x'), (error) => error.code === 'unknown_plugin');
});

test('an entry path that climbs out of the folder is refused', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: makePlugin({ extra: { entry: '../index.mjs' } }), host, auditStore, transport });
  assert.equal(loaded.state, 'refused');
});

test('an incompatible sdk range is refused', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: makePlugin({ extra: { sdk: '^9.0.0' } }), host, auditStore, transport });
  assert.equal(loaded.state, 'refused');
});

test('a register function that throws leaves the plugin refused and detached', async () => {
  const { host, auditStore, transport } = createFixture();
  const dir = makePlugin({ source: "export default { register() { throw new Error('boom'); } };" });
  const loaded = await loadPlugin({ dir, host, auditStore, transport });
  assert.equal(loaded.state, 'refused');
  await assert.rejects(() => host.callHandler('probe-plugin', 'x'), (error) => error.code === 'unknown_plugin');
});

test('unloading calls dispose and detaches the plugin', async () => {
  const { host, auditStore, transport } = createFixture();
  const dir = makePlugin({
    source: "export default { register() {}, dispose() { globalThis.__disposed = true; } };"
  });
  const loaded = await loadPlugin({ dir, host, auditStore, transport });
  await unloadPlugin(loaded, host);
  assert.equal(globalThis.__disposed, true);
  delete globalThis.__disposed;
  await assert.rejects(() => host.callHandler('probe-plugin', 'x'), (error) => error.code === 'unknown_plugin');
});