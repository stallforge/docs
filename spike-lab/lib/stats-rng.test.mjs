// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { percentile, summarize } from './stats.mjs';
import { int, mulberry32, pick, shuffle } from './rng.mjs';

const oneToTwenty = Array.from({ length: 20 }, (_, i) => i + 1);

test('percentile uses the nearest-rank method', () => {
  assert.equal(percentile(oneToTwenty, 95), 19);
  assert.equal(percentile(oneToTwenty, 50), 10);
  assert.equal(percentile(oneToTwenty, 100), 20);
  assert.equal(percentile(oneToTwenty, 0), 1);
  assert.equal(percentile([7], 99), 7);
});

test('percentile returns NaN for an empty list', () => {
  assert.ok(Number.isNaN(percentile([], 95)));
});

test('percentile handles unsorted input without mutating it', () => {
  const input = [5, 1, 3, 2, 4];
  assert.equal(percentile(input, 50), 3);
  assert.deepEqual(input, [5, 1, 3, 2, 4]);
});

test('summarize reports count, extremes, mean and percentiles', () => {
  const hundred = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.deepEqual(summarize(hundred), { count: 100, min: 1, max: 100, mean: 50.5, p50: 50, p95: 95, p99: 99 });
  assert.equal(summarize([]).count, 0);
  assert.ok(Number.isNaN(summarize([]).p95));
});

test('the same seed gives the same sequence and different seeds differ', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  const c = mulberry32(43);
  const seqA = Array.from({ length: 10 }, () => a());
  const seqB = Array.from({ length: 10 }, () => b());
  const seqC = Array.from({ length: 10 }, () => c());
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
});

test('values fall in [0, 1)', () => {
  const rng = mulberry32(1);
  for (let i = 0; i < 1000; i += 1) {
    const value = rng();
    assert.ok(value >= 0 && value < 1);
  }
});

test('int is inclusive and covers its range, pick returns a member', () => {
  const rng = mulberry32(5);
  const seen = new Set();
  for (let i = 0; i < 300; i += 1) seen.add(int(rng, 3, 5));
  assert.deepEqual([...seen].sort(), [3, 4, 5]);
  const items = ['a', 'b', 'c'];
  for (let i = 0; i < 50; i += 1) assert.ok(items.includes(pick(rng, items)));
  assert.throws(() => pick(rng, []));
});

test('shuffle returns a deterministic permutation and leaves the input alone', () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const one = shuffle(mulberry32(9), input);
  const two = shuffle(mulberry32(9), input);
  assert.deepEqual(one, two);
  assert.deepEqual([...one].sort((x, y) => x - y), input);
  assert.deepEqual(input, [1, 2, 3, 4, 5, 6, 7, 8]);
});
