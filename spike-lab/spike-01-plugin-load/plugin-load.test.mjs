// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlugin, validateManifest } from '../lib-sdk/loader.mjs';
import { createFixture } from '../lib-sdk/test-fixture.mjs';
import { runPluginTest } from './harness.mjs';
import { MALFORMED } from './malformed.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const helloDir = path.join(here, 'plugin-hello');

test('hello loads and is active', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: helloDir, host, auditStore, transport });
  assert.equal(loaded.state, 'active');
});

test('the undeclared call is rejected and leaves exactly one audit row', async () => {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: helloDir, host, auditStore, transport });
  await assert.rejects(
    () => loaded.plugin.module.tryUndeclared(loaded.plugin.sdk),
    (error) => error.code === 'capability_denied'
  );
  const rows = auditStore.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].plugin, 'hello');
  assert.equal(rows[0].capability, 'network:fetch');
});

test('all five malformed manifests are rejected', () => {
  assert.equal(MALFORMED.length, 5);
  for (const { id, manifest } of MALFORMED) {
    assert.equal(validateManifest(manifest).ok, false, id);
  }
});

test('the harness returns exit code 0 for the passing hello test', async () => {
  assert.equal(await runPluginTest(helloDir), 0);
});

test('the harness returns a non-zero exit code for a failing plugin test', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'failing-plugin-'));
  fs.writeFileSync(
    path.join(dir, 'manifest.json'),
    JSON.stringify({ name: 'failing', version: '0.1.0', sdk: '^0.1.0', type: 'example', entry: 'index.mjs' })
  );
  fs.writeFileSync(path.join(dir, 'index.mjs'), 'export default { register() {} };');
  fs.writeFileSync(
    path.join(dir, 'fail.test.mjs'),
    "import test from 'node:test';\ntest('fails on purpose', () => { throw new Error('boom'); });\n"
  );
  assert.notEqual(await runPluginTest(dir), 0);
});