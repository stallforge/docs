// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS, runScenarios } from './scenarios.mjs';

test('at least nine scenarios exist', () => {
  assert.ok(SCENARIOS.length >= 9);
});

test('every scenario passes through the loopback transport against the fake provider', async () => {
  const outcomes = await runScenarios();
  for (const outcome of outcomes) assert.equal(outcome.ok, true, `${outcome.id}: ${outcome.error}`);
});