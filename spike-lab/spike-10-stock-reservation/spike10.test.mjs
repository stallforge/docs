// UNTESTED DRAFT
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPool, createScratchDb, isPgAvailable } from '../lib/pgtest.mjs';
import { prepareStockDb, seedVariants } from '../lib-stock/schema.mjs';
import { auditStock, stockContention, randomCarts } from './scenarios.mjs';
import { promoCap, promoPerCustomer } from './promo.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'PostgreSQL is not reachable: not run';
let db;
let pool;

before(async () => {
  if (!available) return;
  db = await createScratchDb('stockscn');
  await prepareStockDb(db.url);
  pool = createPool(db.url, 60);
});

after(async () => {
  if (pool) await pool.end();
  if (db) await db.drop();
});

test('a small contention run reserves exactly the stock and nothing more', { skip }, async () => {
  const result = await stockContention(pool, { launched: 80, stock: 7 });
  assert.equal(result.units_reserved, 7);
  assert.equal(result.succeeded, 7);
  assert.equal(result.oversell_units, 0);
});

test('random carts leave no unresolved deadlock and no oversell', { skip }, async () => {
  const result = await randomCarts(pool, { carts: 300, clients: 30, variants: 20, stock: 20, seed: 3 });
  assert.equal(result.unresolved_deadlocks, 0);
  assert.equal(result.oversell_units, 0);
  assert.equal(result.succeeded + result.insufficient_stock, 300);
});

test('the audit reports oversell when the books disagree (the check can fail)', { skip }, async () => {
  const [variantId] = await seedVariants(pool, 1, 5);
  await pool.query(
    "insert into reservations (id, cart_id, variant_id, qty, state) values ($1, $2, $3, 3, 'held')",
    [randomUUID(), randomUUID(), variantId]
  );
  const audit = await auditStock(pool, [variantId]);
  assert.ok(audit.oversell_units > 0);
});

test('a capped promotion admits exactly the cap', { skip }, async () => {
  const result = await promoCap(pool, { customers: 60, maxUses: 9, code: 'SMALLCAP' });
  assert.equal(result.redemptions, 9);
  assert.equal(result.over_redemptions, 0);
});

test('a per-customer limit of one holds under concurrent attempts', { skip }, async () => {
  const result = await promoPerCustomer(pool, { customers: 20, attempts: 5, code: 'SMALLONE' });
  assert.equal(result.per_customer_violations, 0);
  assert.equal(result.redemptions, 20);
});