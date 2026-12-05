// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from './evaluate.mjs';

const section = {
  title: 'Fixture',
  folder: 'spike-00-fixture',
  checks: [
    { id: 'x.threshold_eq', kind: 'threshold', op: 'eq', value: 20, unit: 'runs' },
    { id: 'x.threshold_lt', kind: 'threshold', op: 'lt', value: 5, unit: 'percent' },
    { id: 'x.validity_gte', kind: 'validity', op: 'gte', value: 3, unit: 'swaps' },
    { id: 'x.info', kind: 'informational', op: 'record', unit: 'ms' }
  ]
};

const good = () => ({
  'x.threshold_eq': { value: 20 },
  'x.threshold_lt': { value: 4 },
  'x.validity_gte': { value: 3 },
  'x.info': { value: 9 }
});

function single(op, expected, observed) {
  const one = { checks: [{ id: 'x.one', kind: 'threshold', op, value: expected, unit: 'u' }] };
  return evaluate(one, { 'x.one': { value: observed } });
}

test('all good metrics give PASS and informational values are stored', () => {
  const result = evaluate(section, good());
  assert.equal(result.mechanical_verdict, 'PASS');
  assert.equal(result.checks.length, 4);
  const info = result.checks.find((check) => check.id === 'x.info');
  assert.equal(info.observed, 9);
  assert.equal(info.pass, true);
});

test('each operator passes exactly when the comparison holds', () => {
  const table = [
    ['eq', 5, 5, true],
    ['eq', 6, 5, false],
    ['eq', true, true, true],
    ['eq', false, true, false],
    ['lt', 5, 4, true],
    ['lt', 5, 5, false],
    ['lte', 5, 5, true],
    ['lte', 5, 6, false],
    ['gt', 5, 6, true],
    ['gt', 5, 5, false],
    ['gte', 5, 5, true],
    ['gte', 5, 4, false]
  ];
  for (const [op, expected, observed, shouldPass] of table) {
    const result = single(op, expected, observed);
    assert.equal(result.checks[0].pass, shouldPass, `${op} expected ${expected} observed ${observed}`);
    assert.equal(result.mechanical_verdict, shouldPass ? 'PASS' : 'FAIL');
  }
});

test('informational checks and op record never fail', () => {
  const metrics = good();
  metrics['x.info'] = { value: 'anything at all' };
  assert.equal(evaluate(section, metrics).mechanical_verdict, 'PASS');
  const without = good();
  delete without['x.info'];
  const result = evaluate(section, without);
  assert.equal(result.mechanical_verdict, 'PASS');
  assert.equal(result.checks.find((check) => check.id === 'x.info').observed, null);
});

test('a missing threshold metric is NOT_RUN and does not pass', () => {
  const metrics = good();
  delete metrics['x.threshold_lt'];
  const result = evaluate(section, metrics);
  assert.equal(result.mechanical_verdict, 'NOT_RUN');
  assert.equal(result.checks.find((check) => check.id === 'x.threshold_lt').pass, false);
});

test('a missing validity metric is NOT_RUN', () => {
  const metrics = good();
  delete metrics['x.validity_gte'];
  assert.equal(evaluate(section, metrics).mechanical_verdict, 'NOT_RUN');
});

test('a failing validity check gives INVALID_HARNESS even when a threshold also fails', () => {
  const metrics = good();
  metrics['x.validity_gte'] = { value: 2 };
  metrics['x.threshold_eq'] = { value: 1 };
  assert.equal(evaluate(section, metrics).mechanical_verdict, 'INVALID_HARNESS');
});

test('a failing threshold gives FAIL', () => {
  const metrics = good();
  metrics['x.threshold_eq'] = { value: 19 };
  assert.equal(evaluate(section, metrics).mechanical_verdict, 'FAIL');
});

test('NOT_RUN takes precedence over INVALID_HARNESS', () => {
  const metrics = good();
  metrics['x.validity_gte'] = { value: 0 };
  delete metrics['x.threshold_eq'];
  assert.equal(evaluate(section, metrics).mechanical_verdict, 'NOT_RUN');
});

test('a not_run entry for a required check gives NOT_RUN even when a metric exists', () => {
  const result = evaluate(section, good(), [{ id: 'x.threshold_eq', reason: 'tool missing' }]);
  assert.equal(result.mechanical_verdict, 'NOT_RUN');
  assert.equal(result.checks.find((check) => check.id === 'x.threshold_eq').pass, false);
});

test('a not_run entry for an informational check does not change the verdict', () => {
  const result = evaluate(section, good(), [{ id: 'x.info', reason: 'optional' }]);
  assert.equal(result.mechanical_verdict, 'PASS');
});

test('an invalid section or an unknown operator throws', () => {
  assert.throws(() => evaluate({}, {}));
  assert.throws(() =>
    evaluate({ checks: [{ id: 'x', kind: 'threshold', op: 'approx', value: 1 }] }, { x: { value: 1 } })
  );
});
