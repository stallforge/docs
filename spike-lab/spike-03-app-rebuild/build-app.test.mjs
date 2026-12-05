// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { rebuildAndWarm } from './build-app.mjs';
import { makeRouteSet } from './routes.mjs';
import { compileCount, resetValidators } from './validators.mjs';

test('a swap enabling a 20-route plugin keeps the route total within 20 of the target size', async () => {
  resetValidators();
  const target = 100;
  const state = {
    coreRoutes: makeRouteSet(target - 20, { prefix: 'a' }),
    plugins: [{ name: 'x', routes: makeRouteSet(20, { prefix: 'xa' }) }]
  };
  const app = await rebuildAndWarm(state);
  assert.ok(Math.abs(app.routes.length - target) <= 20);
});

test('routes validate their input', async () => {
  resetValidators();
  const state = { coreRoutes: makeRouteSet(4, { prefix: 'b' }), plugins: [] };
  const app = await rebuildAndWarm(state);
  const post = (body) =>
    app.fetch(
      new Request('http://localhost/b1/items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      })
    );
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ name_b1: 'x' })).status, 200);
  const get = await app.fetch(new Request('http://localhost/b0/items/7?name_b0=x'));
  assert.equal(get.status, 200);
  assert.equal((await app.fetch(new Request('http://localhost/healthz'))).status, 200);
});

test('after a second swap with identical schemas the compile counter has not moved', async () => {
  resetValidators();
  const state = { coreRoutes: makeRouteSet(50, { prefix: 'c' }), plugins: [] };
  await rebuildAndWarm(state);
  state.plugins = [{ name: 'x', routes: makeRouteSet(20, { prefix: 'cx' }) }];
  await rebuildAndWarm(state);
  const afterFirst = compileCount();
  state.plugins = [];
  await rebuildAndWarm(state);
  state.plugins = [{ name: 'x', routes: makeRouteSet(20, { prefix: 'cx' }) }];
  await rebuildAndWarm(state);
  assert.equal(compileCount() - afterFirst, 0);
});

test('negative control: new schemas on a swap do move the compile counter', async () => {
  resetValidators();
  const state = { coreRoutes: makeRouteSet(10, { prefix: 'n' }), plugins: [] };
  await rebuildAndWarm(state);
  const before = compileCount();
  state.plugins = [{ name: 'y', routes: makeRouteSet(20, { prefix: 'ny' }) }];
  await rebuildAndWarm(state);
  assert.equal(compileCount() - before, 20);
});