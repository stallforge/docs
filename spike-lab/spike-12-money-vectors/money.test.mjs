// UNTESTED DRAFT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mulberry32 } from '../lib/rng.mjs';
import { roundDiv, allocate, calculate, evaluateCart } from './money.mjs';
import { REQUIRED_CATEGORIES, runProperty } from './property.mjs';
import { chooseVectors } from './spot-check.mjs';

const folder = path.dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(fs.readFileSync(path.join(folder, 'vectors.json'), 'utf8'));
const python = spawnSync('python3', ['--version'], { encoding: 'utf8' });
const pythonSkip = !python.error && python.status === 0 ? false : 'python3 is not available: not run';

function allStrings(value) {
  if (typeof value === 'string') return true;
  if (Array.isArray(value)) return value.every(allStrings);
  if (value !== null && typeof value === 'object') return Object.values(value).every(allStrings);
  return false;
}

test('roundDiv rounds exact halves by mode', () => {
  assert.equal(roundDiv(5n, 10n, 'half_up'), 1n);
  assert.equal(roundDiv(5n, 10n, 'half_even'), 0n);
  assert.equal(roundDiv(15n, 10n, 'half_even'), 2n);
  assert.equal(roundDiv(25n, 10n, 'half_even'), 2n);
  assert.equal(roundDiv(14n, 10n), 1n);
  assert.equal(roundDiv(1n, 3n), 0n);
  assert.equal(roundDiv(2n, 3n), 1n);
  assert.throws(() => roundDiv(1n, 2n, 'half_down'));
});

test('allocate gives leftover units to the largest remainders, ties to the lower index, and caps at the sum', () => {
  assert.deepEqual(allocate(100n, [1000n, 1000n, 1000n]), [34n, 33n, 33n]);
  assert.deepEqual(allocate(1000n, [3000n, 1000n, 333n]), [692n, 231n, 77n]);
  assert.deepEqual(allocate(5000n, [2000n, 1500n]), [2000n, 1500n]);
  assert.deepEqual(allocate(10n, [0n, 0n]), [0n, 0n]);
});

test('the vector file has 40 to 100 vectors with complete fields and string amounts', () => {
  assert.ok(vectors.length >= 40 && vectors.length <= 100, `found ${vectors.length}`);
  const ids = new Set(vectors.map((v) => v.id));
  assert.equal(ids.size, vectors.length);
  for (const v of vectors) {
    for (const key of ['id', 'categories', 'description', 'currency', 'exponent', 'rounding_mode', 'inclusive_policy', 'lines', 'order_discount_fixed_minor', 'refund_events', 'expected', 'worked']) {
      assert.ok(key in v, `${v.id} lacks ${key}`);
    }
    assert.ok(v.worked.length >= 2, `${v.id} has no worked steps`);
    assert.ok(allStrings(v.expected.lines) && allStrings(v.expected.order) && allStrings(v.expected.refunds), `${v.id} has a non-string expected value`);
    for (const line of v.lines) assert.equal(typeof line.unit_price_minor, 'string');
  }
});

test('every required category has at least three vectors', () => {
  const counts = {};
  for (const v of vectors) for (const c of v.categories) counts[c] = (counts[c] ?? 0) + 1;
  for (const category of REQUIRED_CATEGORIES) assert.ok((counts[category] ?? 0) >= 3, `${category} has ${counts[category] ?? 0}`);
});

for (const v of vectors) {
  test(`vector ${v.id} reproduces its hand-worked expected values`, () => {
    assert.deepEqual(evaluateCart(v), v.expected);
  });
}

test('a changed expected value is detected (the comparison can fail)', () => {
  const copy = structuredClone(vectors[0]);
  copy.expected.order.grand_total = String(BigInt(copy.expected.order.grand_total) + 1n);
  assert.notDeepEqual(evaluateCart(copy), copy.expected);
});

test('an amount given as a JavaScript number is refused, and an amount above 2^53 is kept exactly', () => {
  const cart = { currency: 'USD', exponent: 2, lines: [{ id: 'L1', kind: 'item', unit_price_minor: 100, qty: 1, rate_bp: 0 }] };
  assert.throws(() => calculate(cart), TypeError);
  cart.lines[0].unit_price_minor = '9007199254740993';
  assert.equal(calculate(cart).order.grand_total, '9007199254740993');
});

test('500 random carts keep every allocation, sum and refund invariant', () => {
  const run = runProperty(mulberry32(7), 500);
  assert.equal(run.allocation_sum_violations, 0);
  assert.equal(run.refund_over_paid_violations, 0);
});

test('the spot-check choice is ten distinct vectors and is repeatable', () => {
  const first = chooseVectors(vectors).map((v) => v.id);
  assert.equal(new Set(first).size, 10);
  assert.deepEqual(first, chooseVectors(vectors).map((v) => v.id));
});

test('vectors.json is not newer than money.mjs unless a correction was logged', { skip: fs.existsSync(path.join(folder, 'corrections.md')) ? 'corrections.md exists' : false }, () => {
  const vectorsTime = fs.statSync(path.join(folder, 'vectors.json')).mtimeMs;
  const moneyTime = fs.statSync(path.join(folder, 'money.mjs')).mtimeMs;
  assert.ok(vectorsTime <= moneyTime, 'vectors.json was modified after money.mjs');
});

test('the Python reference accepts the vectors and rejects a changed one', { skip: pythonSkip }, () => {
  const script = path.join(folder, 'reference_decimal.py');
  const good = spawnSync('python3', [script, '--check', path.join(folder, 'vectors.json')], { encoding: 'utf8' });
  assert.equal(good.status, 0, good.stdout);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'money-test-'));
  try {
    const changed = structuredClone(vectors);
    changed[0].expected.order.tax_total = '999999';
    const file = path.join(scratch, 'changed.json');
    fs.writeFileSync(file, JSON.stringify(changed));
    const bad = spawnSync('python3', [script, '--check', file], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /MISMATCH v01/);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});