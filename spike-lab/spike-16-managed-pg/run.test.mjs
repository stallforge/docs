// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

test('without the provider variables the run exits 2 and writes a not-run result', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'spike16-run-'));
  try {
    const env = { PATH: process.env.PATH };
    const run = spawnSync(process.execPath, [path.join(here, 'run.mjs'), '--out-dir', out], { env, encoding: 'utf8' });
    assert.equal(run.status, 2, run.stderr);
    assert.match(run.stdout, /NOT RUN/);
    const results = JSON.parse(fs.readFileSync(path.join(out, 'results.json'), 'utf8'));
    assert.equal(results.mechanical_verdict, 'NOT_RUN');
    assert.ok(results.not_run.length >= 5);
    assert.equal(JSON.stringify(results).includes('://'), false);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});