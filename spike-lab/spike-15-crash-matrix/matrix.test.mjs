// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isPgAvailable } from '../lib/pgtest.mjs';
import { buildTemplate } from '../lib-cutover/seed.mjs';
import { KILL_POINTS, loadExpectedOutcomes, parseExpectedOutcomes, runKillPoint } from './matrix.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';

test('the expected outcomes file lists nine kill points and the harness reads the authority from it', () => {
  const expected = loadExpectedOutcomes();
  assert.equal(expected.size, 9);
  assert.equal(expected.get('K7b'), 'postgres');
  for (const id of ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7a', 'K8']) assert.equal(expected.get(id), 'sqlite');
  assert.equal(parseExpectedOutcomes('| K9 | x | y | z | PostgreSQL, writable |').get('K9'), 'postgres');
});

test('every kill point recovers to exactly one writable database with no lost acknowledged write', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crash-matrix-test-'));
  try {
    const template = path.join(dir, 'template.db');
    buildTemplate(template, { seed: 5, users: 30, audit: 2500, secrets: 3, plugins: 3 });
    for (const point of KILL_POINTS) {
      const outcome = await runKillPoint({ point, runIndex: 1, templatePath: template, workDir: dir, seed: 5, chunkSize: 100, timeoutMs: 120000 });
      assert.deepEqual(outcome.problems, [], `${point.id}: ${outcome.problems.join('; ')}`);
      assert.equal(outcome.lost, 0);
      assert.ok(outcome.writerKinds >= 5, `${point.id}: only ${outcome.writerKinds} writer kinds acknowledged a write`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});