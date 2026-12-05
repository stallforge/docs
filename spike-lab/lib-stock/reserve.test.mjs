// UNTESTED DRAFT
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPool, createScratchDb, isPgAvailable } from '../lib/pgtest.mjs';
import { mulberry32, shuffle } from '../lib/rng.mjs';
import { prepareStockDb, seedVariants } from './schema.mjs';
import { reserveCart } from './reserve.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'PostgreSQL is not reachable: not run';
let db;
let pool;

before(async () => {
  if (!available) return;
  db = await createScratchDb('stock');
  await prepareStockDb(db.url);
  pool = createPool(db.url, 40);
});

after(async () => {
  if (pool) await pool.end();
  if (db) await db.drop();
});

async function scalar(sql, params = []) {
  const result = await pool.query(sql, params);
  return Number(Object.values(result.rows[0])[0]);
}

test('a single reservation updates the balance, the reservation and the ledger', { skip }, async () => {
  const [variantId] = await seedVariants(pool, 1, 5);
  const cartId = randomUUID();
  const result = await reserveCart(pool, { cartId, lines: [{ variantId, qty: 2 }] });
  assert.equal(result.ok, true);
  assert.equal(await scalar('select reserved from inventory_balance where variant_id = $1', [variantId]), 2);
  assert.equal(await scalar('select count(*) from reservations where cart_id = $1', [cartId]), 1);
  assert.equal(await scalar("select sum(qty) from inventory_ledger where cart_id = $1 and kind = 'reserve'", [cartId]), 2);
});

test('insufficient stock reserves nothing', { skip }, async () => {
  const [variantId] = await seedVariants(pool, 1, 1);
  const cartId = randomUUID();
  const result = await reserveCart(pool, { cartId, lines: [{ variantId, qty: 2 }] });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'insufficient_stock');
  assert.equal(await scalar('select reserved from inventory_balance where variant_id = $1', [variantId]), 0);
  assert.equal(await scalar('select count(*) from reservations where cart_id = $1', [cartId]), 0);
});

test('a cart whose second line fails rolls the first line back', { skip }, async () => {
  const [plenty, scarce] = await seedVariants(pool, 2, 3);
  await pool.query('update inventory_balance set on_hand = 0 where variant_id = $1', [scarce]);
  const cartId = randomUUID();
  const result = await reserveCart(pool, {
    cartId,
    lines: [{ variantId: plenty, qty: 1 }, { variantId: scarce, qty: 1 }]
  });
  assert.equal(result.ok, false);
  assert.equal(await scalar('select reserved from inventory_balance where variant_id = $1', [plenty]), 0);
  assert.equal(await scalar('select count(*) from inventory_ledger where cart_id = $1', [cartId]), 0);
});

test('60 concurrent single-unit carts on stock 10 reserve exactly 10', { skip }, async () => {
  const [variantId] = await seedVariants(pool, 1, 10);
  const results = await Promise.all(
    Array.from({ length: 60 }, (_, i) =>
      reserveCart(pool, { cartId: randomUUID(), lines: [{ variantId, qty: 1 }] }, { rng: mulberry32(i + 1) })
    )
  );
  assert.equal(results.filter((r) => r.ok).length, 10);
  assert.equal(await scalar('select reserved from inventory_balance where variant_id = $1', [variantId]), 10);
  assert.equal(await scalar('select coalesce(sum(qty), 0) from reservations where variant_id = $1', [variantId]), 10);
});

async function hotWorkload({ ordered, maxRetries }) {
  const hot = await seedVariants(pool, 5, 1_000_000);
  const rng = mulberry32(5);
  const carts = Array.from({ length: 120 }, () => ({
    cartId: randomUUID(),
    lines: shuffle(rng, hot).slice(0, 4).map((variantId) => ({ variantId, qty: 1 }))
  }));
  const outcomes = [];
  for (let start = 0; start < carts.length; start += 40) {
    const batch = carts.slice(start, start + 40).map((cart, i) =>
      reserveCart(pool, cart, { ordered, maxRetries, holdMs: 2, rng: mulberry32(start + i + 100) })
    );
    outcomes.push(...(await Promise.all(batch)));
  }
  return outcomes;
}

test('locking lines in random order deadlocks on hot variants (the control can fail)', { skip }, async () => {
  const outcomes = await hotWorkload({ ordered: false, maxRetries: 0 });
  const deadlocks = outcomes.reduce((sum, r) => sum + r.deadlocks, 0);
  assert.ok(deadlocks >= 1, `expected at least one deadlock, saw ${deadlocks}`);
});

test('locking lines in sorted variant order leaves no deadlock and no failed cart', { skip }, async () => {
  const outcomes = await hotWorkload({ ordered: true, maxRetries: 5 });
  assert.equal(outcomes.filter((r) => !r.ok).length, 0);
  assert.equal(outcomes.reduce((sum, r) => sum + r.deadlocks, 0), 0);
});