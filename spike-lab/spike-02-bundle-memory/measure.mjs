// UNTESTED DRAFT
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { makeBundleSource, writeBundle } from './make-bundle.mjs';
import { createHostContext, diffHandles, forceGc, snapshotHandles, tick } from './handles.mjs';

// Activates and disposes `versions` distinct bundles and measures resident memory and live handles.
export async function measureSeries({ sizeKb, versions, workDir, name, limitBytes }) {
  const host = createHostContext();
  const hashes = new Set();
  let bundleBytes = 0;

  const load = async (label) => {
    const written = writeBundle(workDir, name, makeBundleSource({ sizeKb, version: label }));
    const mod = await import(pathToFileURL(written.file).href);
    const instance = await mod.activate(host.ctx);
    return { instance, written };
  };

  for (let i = 0; i < 3; i += 1) {
    const { instance } = await load(`${name}-warm-${i}`);
    await instance.dispose();
  }
  await forceGc();
  const baselineHandles = snapshotHandles(host);
  const baselineRss = process.memoryUsage().rss;

  let maxHandleDiff = 0;
  const kinds = new Set();
  for (let i = 0; i < versions; i += 1) {
    let loaded = await load(`${name}-v${i}`);
    hashes.add(loaded.written.sha256);
    bundleBytes = loaded.written.bytes;
    await loaded.instance.dispose();
    loaded = null;
    await tick();
    await sleep(10);
    const diff = diffHandles(baselineHandles, snapshotHandles(host));
    if (diff.extra > maxHandleDiff) maxHandleDiff = diff.extra;
    for (const kind of diff.kinds) kinds.add(kind);
  }
  await forceGc();
  const finalRss = process.memoryUsage().rss;
  const growthBytes = finalRss - baselineRss;
  return {
    distinct: hashes.size,
    bundleKb: bundleBytes / 1024,
    baselineRssMb: baselineRss / 1048576,
    finalRssMb: finalRss / 1048576,
    growthKb: growthBytes / 1024,
    growthPct: (growthBytes / limitBytes) * 100,
    maxHandleDiff,
    kinds: [...kinds]
  };
}

// Negative control: a bundle whose dispose does nothing must show at least one extra handle.
export async function measureLeakyControl({ workDir }) {
  const host = createHostContext();
  const before = snapshotHandles(host);
  const written = writeBundle(workDir, 'leaky', makeBundleSource({ sizeKb: 20, version: 'leaky-1', leaky: true }));
  const mod = await import(pathToFileURL(written.file).href);
  const instance = await mod.activate(host.ctx);
  await instance.dispose();
  await tick();
  await sleep(10);
  const diff = diffHandles(before, snapshotHandles(host));
  instance.forceCleanup();
  await tick();
  return diff;
}