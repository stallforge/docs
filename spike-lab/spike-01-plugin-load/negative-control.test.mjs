// UNTESTED DRAFT
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const libSdk = path.resolve(here, '../lib-sdk');
// The copy lives inside the lab so the ajv package still resolves from its parent folders.
const copyRoot = fs.mkdtempSync(path.join(here, '.control-'));
after(() => fs.rmSync(copyRoot, { recursive: true, force: true }));

async function capabilityCheckHolds(libDir) {
  const { createFixture } = await import(pathToFileURL(path.join(libDir, 'test-fixture.mjs')).href);
  const { loadPlugin } = await import(pathToFileURL(path.join(libDir, 'loader.mjs')).href);
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: path.join(here, 'plugin-hello'), host, auditStore, transport });
  let denied = false;
  try {
    await loaded.plugin.module.tryUndeclared(loaded.plugin.sdk);
  } catch (error) {
    denied = error?.code === 'capability_denied';
  }
  const rows = auditStore.rows();
  return denied && rows.length === 1 && rows[0].capability === 'network:fetch';
}

test('the audit check passes with the real facade', async () => {
  assert.equal(await capabilityCheckHolds(libSdk), true);
});

test('negative control: a facade copy without the capability check fails the audit check', async () => {
  const target = path.join(copyRoot, 'lib-sdk');
  fs.cpSync(libSdk, target, { recursive: true });
  const file = path.join(target, 'facade.mjs');
  const text = fs.readFileSync(file, 'utf8');
  const patched = text
    .split('\n')
    .map((line) => (line.includes('// capability-check') ? 'const isAllowed = () => true; // capability-check' : line))
    .join('\n');
  assert.notEqual(patched, text, 'the capability-check line must exist in the facade');
  fs.writeFileSync(file, patched);
  assert.equal(await capabilityCheckHolds(target), false);
});