// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isPgAvailable } from '../lib/pgtest.mjs';
import { buildTemplate } from '../lib-cutover/seed.mjs';
import { openStore } from '../lib-cutover/adapter.mjs';
import { FAILURE_KINDS, checkStoreRules, runForcedFailure, runSuccessRun } from './scenarios.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';

test('strict tables and foreign keys are enforced by the stand-in', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutover-rules-'));
  const store = openStore(path.join(dir, 'rules.db'), { init: true });
  try {
    assert.deepEqual(checkStoreRules(store), { strictRejectsWrongType: true, foreignKeysEnforced: true });
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('each of the five forced-failure kinds rolls back cleanly and the success run matches', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutover-scenarios-'));
  try {
    const template = path.join(dir, 'template.db');
    buildTemplate(template, { users: 20, audit: 1000, secrets: 3, plugins: 3, seed: 11 });
    assert.equal(FAILURE_KINDS.length, 5);
    for (const kind of FAILURE_KINDS) {
      const outcome = await runForcedFailure({ kind, variant: 3, template, workDir: dir, chunkSize: 100, label: kind.id });
      assert.deepEqual(outcome.problems, [], `${kind.id}: ${outcome.problems.join('; ')}`);
      assert.equal(outcome.pass, true);
    }
    const success = await runSuccessRun({ template, workDir: dir, chunkSize: 100 });
    assert.deepEqual(success.problems, []);
    assert.equal(success.mismatches, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});