import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadRuntime, runtimeSource } from './runtime-src.mjs';

test('runtimeSource is null without RUNTIME_SRC', () => {
  const previous = process.env.RUNTIME_SRC;
  delete process.env.RUNTIME_SRC;
  try {
    assert.equal(runtimeSource(), null);
  } finally {
    if (previous === undefined) delete process.env.RUNTIME_SRC;
    else process.env.RUNTIME_SRC = previous;
  }
});

test('runtimeSource resolves when RUNTIME_SRC is set', () => {
  const previous = process.env.RUNTIME_SRC;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-src-'));
  process.env.RUNTIME_SRC = folder;
  try {
    assert.equal(runtimeSource(), path.resolve(folder));
  } finally {
    if (previous === undefined) delete process.env.RUNTIME_SRC;
    else process.env.RUNTIME_SRC = previous;
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('loadRuntime returns null without RUNTIME_SRC', async () => {
  const previous = process.env.RUNTIME_SRC;
  delete process.env.RUNTIME_SRC;
  try {
    assert.equal(await loadRuntime('child/supervisor.mjs'), null);
  } finally {
    if (previous === undefined) delete process.env.RUNTIME_SRC;
    else process.env.RUNTIME_SRC = previous;
  }
});

test('loadRuntime imports an existing module when RUNTIME_SRC is set', async (t) => {
  const previous = process.env.RUNTIME_SRC;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-src-'));
  t.after(() => {
    if (previous === undefined) delete process.env.RUNTIME_SRC;
    else process.env.RUNTIME_SRC = previous;
    fs.rmSync(folder, { recursive: true, force: true });
  });
  fs.writeFileSync(path.join(folder, 'probe.mjs'), 'export const ok = true;\n');
  process.env.RUNTIME_SRC = folder;
  const mod = await loadRuntime('probe.mjs');
  assert.equal(mod.ok, true);
});

test('loadRuntime throws when the file is missing', async (t) => {
  const previous = process.env.RUNTIME_SRC;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-src-'));
  t.after(() => {
    if (previous === undefined) delete process.env.RUNTIME_SRC;
    else process.env.RUNTIME_SRC = previous;
    fs.rmSync(folder, { recursive: true, force: true });
  });
  process.env.RUNTIME_SRC = folder;
  await assert.rejects(() => loadRuntime('missing.mjs'));
});
