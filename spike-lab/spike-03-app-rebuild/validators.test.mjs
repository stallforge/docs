// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRouteSet } from './routes.mjs';
import { cacheSize, compileCount, getValidator, resetValidators } from './validators.mjs';

test('the same schema returns the same compiled function and compiles once', () => {
  resetValidators();
  const schema = makeRouteSet(1, { prefix: 'v' })[0].schema;
  const first = getValidator(schema);
  const second = getValidator(structuredClone(schema));
  assert.equal(first, second);
  assert.equal(compileCount(), 1);
  assert.equal(cacheSize(), 1);
});

test('different schemas compile separately', () => {
  resetValidators();
  for (const route of makeRouteSet(5, { prefix: 'd' })) getValidator(route.schema);
  assert.equal(compileCount(), 5);
});

test('a compiled validator accepts a valid body and rejects an invalid one with errors', () => {
  resetValidators();
  const route = makeRouteSet(1, { prefix: 'ok' })[0];
  const validate = getValidator(route.schema);
  assert.equal(validate({ name_ok0: 'x' }), true);
  assert.equal(validate({}), false);
  assert.ok(validate.errors.length > 0);
});