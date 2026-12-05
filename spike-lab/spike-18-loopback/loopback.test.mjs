// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { ADVERSARIAL, countRejections } from './adversarial.mjs';
import { CASES, runSuite } from './suite.mjs';

test('the suite has at least 15 cases and the adversarial list has at least 10', () => {
  assert.ok(CASES.length >= 15);
  assert.ok(ADVERSARIAL.length >= 10);
});

test('every case passes over both transports with equal results', async () => {
  const direct = await runSuite('direct');
  const loopback = await runSuite('loopback');
  for (const outcome of [...direct, ...loopback]) assert.equal(outcome.ok, true, `${outcome.id}: ${outcome.error}`);
  for (let i = 0; i < direct.length; i += 1) {
    assert.ok(isDeepStrictEqual(direct[i], loopback[i]), `difference in ${direct[i].id}`);
  }
});

test('the loopback transport rejects every adversarial call', async () => {
  const { total, rejected } = await countRejections('loopback');
  assert.equal(rejected, total);
});

test('negative control: the direct transport does not use the plain-data error, so the count can be below the total', async () => {
  const { total, rejected } = await countRejections('direct');
  assert.ok(rejected < total);
});