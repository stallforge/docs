// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeBundleSource, writeBundle } from './make-bundle.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-test-'));

test('typical bundles are at least 200 KB and have distinct SHA-256 values', () => {
  const dir = tmp();
  const hashes = new Set();
  for (let i = 0; i < 5; i += 1) {
    const written = writeBundle(dir, 'typical', makeBundleSource({ sizeKb: 250, version: `v${i}` }));
    assert.ok(written.bytes >= 250 * 1024);
    hashes.add(written.sha256);
  }
  assert.equal(hashes.size, 5);
});

test('a large bundle is at least 1 MB', () => {
  const written = writeBundle(tmp(), 'large', makeBundleSource({ sizeKb: 1024, version: 'big' }));
  assert.ok(written.bytes >= 1024 * 1024);
});

test('a bundle is a loadable module that exports activate', async () => {
  const written = writeBundle(tmp(), 'loadable', makeBundleSource({ sizeKb: 20, version: 'x' }));
  const mod = await import(pathToFileURL(written.file).href);
  assert.equal(typeof mod.activate, 'function');
  assert.equal(mod.VERSION_TAG, 'x');
});

test('the same source cannot be written twice for one plugin name', () => {
  const dir = tmp();
  const source = makeBundleSource({ sizeKb: 20, version: 'same' });
  writeBundle(dir, 'twice', source);
  assert.throws(() => writeBundle(dir, 'twice', source));
});