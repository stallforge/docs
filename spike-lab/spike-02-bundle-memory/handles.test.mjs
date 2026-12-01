// UNTESTED DRAFT
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeBundleSource, writeBundle } from './make-bundle.mjs';
import { createHostContext, diffHandles, snapshotHandles, tick } from './handles.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'handles-test-'));

async function activateBundle(host, leaky, version) {
  const written = writeBundle(tmp(), 'h', makeBundleSource({ sizeKb: 20, version, leaky }));
  const mod = await import(pathToFileURL(written.file).href);
  return mod.activate(host.ctx);
}

async function settle(host, baseline) {
  // process.getActiveResourcesInfo is process-global; wait for close callbacks and sibling tests' noise to drain.
  for (let i = 0; i < 30; i += 1) {
    await tick();
    if (diffHandles(baseline, snapshotHandles(host)).extra === 0) return;
  }
}

// Handle snapshots use process-global getActiveResourcesInfo; run these tests one at a time.
describe('handles', { concurrency: 1 }, () => {
  test('a well-behaved bundle creates handles on activate and leaves none after dispose', async () => {
    const host = createHostContext();
    const baseline = snapshotHandles(host);
    const instance = await activateBundle(host, false, 'good-1');
    assert.ok(diffHandles(baseline, snapshotHandles(host)).extra >= 4);
    await instance.dispose();
    await settle(host, baseline);
    assert.equal(diffHandles(baseline, snapshotHandles(host)).extra, 0);
  });

  test('negative control: the leaky bundle shows at least one extra handle after dispose', async () => {
    const host = createHostContext();
    const baseline = snapshotHandles(host);
    const instance = await activateBundle(host, true, 'leaky-1');
    try {
      await instance.dispose();
      await tick();
      assert.ok(diffHandles(baseline, snapshotHandles(host)).extra >= 1);
    } finally {
      instance.forceCleanup();
      await settle(host, baseline);
    }
  });

  test('diffHandles counts only additions per type', () => {
    const diff = diffHandles(['Timeout', 'Timeout', 'TCPServerWrap'], ['Timeout', 'TCPServerWrap', 'TCPServerWrap', 'emitter-listener']);
    assert.equal(diff.extra, 2);
    assert.deepEqual(diff.kinds.sort(), ['TCPServerWrap:1', 'emitter-listener:1']);
  });
});
