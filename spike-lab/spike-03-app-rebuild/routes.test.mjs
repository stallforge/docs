// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, sha256Hex } from '../lib/results.mjs';
import { makeRouteSet } from './routes.mjs';

const hash = (route) => sha256Hex(canonicalJson(route.schema));

test('makeRouteSet returns n routes with distinct schema hashes and distinct paths', () => {
  const routes = makeRouteSet(300, { prefix: 't' });
  assert.equal(routes.length, 300);
  assert.equal(new Set(routes.map(hash)).size, 300);
  assert.equal(new Set(routes.map((route) => `${route.method} ${route.path}`)).size, 300);
  assert.ok(routes.some((route) => route.method === 'GET'));
  assert.ok(routes.some((route) => route.method === 'POST'));
});

test('the same prefix gives the same schemas and another prefix gives different ones', () => {
  const a = makeRouteSet(10, { prefix: 'a' }).map(hash);
  const again = makeRouteSet(10, { prefix: 'a' }).map(hash);
  const other = makeRouteSet(10, { prefix: 'b' }).map(hash);
  assert.deepEqual(a, again);
  assert.equal(a.filter((value) => other.includes(value)).length, 0);
});