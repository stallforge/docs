// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const spawnNode = (args) => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, args, { encoding: 'utf8', env });
};

test('under the disallow flag an Ajv compile throws', () => {
  const result = spawnNode(['--disallow-code-generation-from-strings', path.join(here, 'csp-check.mjs')]);
  assert.equal(result.status, 0, result.stderr);
  const info = JSON.parse(result.stdout.trim().split('\n').pop());
  assert.equal(info.code_generation_allowed, false);
  assert.equal(info.compile_threw, true);
});

test('negative control: without the flag the check fails because compiling works', () => {
  const result = spawnNode([path.join(here, 'csp-check.mjs')]);
  assert.equal(result.status, 1);
  const info = JSON.parse(result.stdout.trim().split('\n').pop());
  assert.equal(info.compile_threw, false);
});

test('server-side validation rejects an invalid body with readable errors and accepts a valid one', () => {
  const result = spawnNode([path.join(here, 'server-validation-check.mjs')]);
  assert.equal(result.status, 0, result.stderr);
  const info = JSON.parse(result.stdout.trim().split('\n').pop());
  assert.deepEqual(info, { invalid_rejected: true, readable_errors: true, valid_accepted: true });
});