// UNTESTED DRAFT
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScratchDb, isPgAvailable } from '../lib/pgtest.mjs';
import { seedVariants } from '../lib-stock/schema.mjs';
import { prepareCheckoutDb } from './schema.mjs';
import { createEnv, makeCtx, checkRun } from './harness.mjs';
import { advanceTo } from './virtual-time.mjs';
import { idemKey } from './fake-provider.mjs';
import { beginAuthorization, completeCart, startPayment } from './checkout.mjs';
import { scenarioA, scenarioB, scenarioC } from './scenarios.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'PostgreSQL is not reachable: not run';
let db;
let env;

before(async () => {
  if (!available) return;
  db = await createScratchDb('checkout');
  await prepareCheckoutDb(db.url);
  env = createEnv(db.url);
});

after(async () => {
  if (env) await env.close();
  if (db) await db.drop();
});

function assertClean(result, label) {
  assert.equal(result.duplicate_orders, 0, `${label}: duplicate orders`);
  assert.equal(result.double_charges, 0, `${label}: double charges`);
  assert.equal(result.unresolved, 0, `${label}: unresolved carts`);
  assert.equal(result.oversold_units, 0, `${label}: oversold units`);
  assert.ok(result.max_resolution_ms <= 15 * 60_000, `${label}: resolution took too long`);
}

test('the fake provider is idempotent by key and refuses to void a captured charge', { skip }, async () => {
  const ctx = await makeCtx(env, 'prov-1', false);
  const cartId = randomUUID();
  const key = idemKey(cartId, 'authorize');
  await ctx.provider.authorize({ cartId, key, amount: 5, latencyMs: 1000 });
  await ctx.provider.authorize({ cartId, key, amount: 5, latencyMs: 1000 });
  const count = await env.pool.query('select count(*)::int as n from fp_charges where idempotency_key = $1', [key]);
  assert.equal(count.rows[0].n, 1);
  assert.equal((await ctx.provider.status(key)).status, 'pending');
  assert.equal((await ctx.provider.capture(key)).ok, false);
  await advanceTo(env.pool, 'prov-1', 2000);
  assert.equal((await ctx.provider.capture(key)).ok, true);
  assert.equal((await ctx.provider.capture(key)).ok, true);
  assert.equal((await ctx.provider.void(key, { cartId })).ok, false);
});

test('completeCart called twice creates one order and returns the existing one', { skip }, async () => {
  const ctx = await makeCtx(env, 'idem-1', true);
  const [variantId] = await seedVariants(env.pool, 1, 1);
  const cartId = randomUUID();
  assert.equal((await startPayment(ctx, { cartId, variantId, qty: 1, amount: 1999 })).ok, true);
  const charge = await beginAuthorization(ctx, cartId, 30_000);
  await advanceTo(env.pool, 'idem-1', charge.ready_at_vms);
  const first = await completeCart(ctx, cartId, { source: 'browser' });
  const second = await completeCart(ctx, cartId, { source: 'webhook' });
  assert.equal(first.kind, 'order_created');
  assert.equal(second.kind, 'existing_order');
  assert.equal((await checkRun(env.pool, 'idem-1')).duplicate_orders, 0);
});

test('concurrent webhook and browser calls give no duplicate order (15 seeded runs)', { skip }, async () => {
  for (let i = 0; i < 15; i += 1) assertClean(await scenarioB(env, 5000 + i), `b-${i}`);
});

test('the naive completion without lock or unique constraint produces a duplicate (the control can fail)', { skip }, async () => {
  let duplicates = 0;
  for (let batch = 0; batch < 6; batch += 1) {
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => scenarioB(env, 6000 + batch * 10 + i, { naive: true })));
    duplicates += results.reduce((sum, r) => sum + r.duplicate_orders, 0);
  }
  assert.ok(duplicates >= 1, 'the naive control showed no duplicate order');
});

test('hold expiry mid-authorization voids when the stock is gone and orders when the hold was extended (24 runs)', { skip }, async () => {
  let ordered = 0;
  let voided = 0;
  for (let i = 0; i < 24; i += 1) {
    const result = await scenarioA(env, 7000 + i);
    assertClean(result, `a-${i}`);
    voided += result.voided_no_stock;
    const orders = await env.pool.query("select count(*)::int as n from orders where run_id = $1", [`a-${7000 + i}`]);
    ordered += orders.rows[0].n;
  }
  assert.ok(voided >= 1, 'no run voided after a released hold');
  assert.ok(ordered >= 1, 'no run created an order');
});

for (const marker of [1, 2, 3, 4, 5]) {
  test(`a real SIGKILL at point ${marker} is resolved by reconciliation within 15 virtual minutes`, { skip }, async () => {
    const result = await scenarioC(env, 8000 + marker, { marker });
    assert.equal(result.killed, true, 'the child was not killed by SIGKILL');
    assertClean(result, `c-${marker}`);
  });
}