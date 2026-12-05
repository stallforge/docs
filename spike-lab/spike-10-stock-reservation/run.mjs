// UNTESTED DRAFT
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { createPool, createScratchDb, isPgAvailable, pgServerVersion } from '../lib/pgtest.mjs';
import { GUARDED_INCREMENT_SHAPE } from '../lib-stock/reserve.mjs';
import { prepareStockDb } from '../lib-stock/schema.mjs';
import { stockContention, randomCarts, hotRow } from './scenarios.mjs';
import { promoCap, promoPerCustomer } from './promo.mjs';

const { values } = parseArgs({
  options: { quick: { type: 'boolean', default: false }, force: { type: 'boolean', default: false } }
});
const section = JSON.parse(readFileSync(new URL('./thresholds.json', import.meta.url), 'utf8'));
const resultsPath = fileURLToPath(new URL('./results.json', import.meta.url));
const SEED = 20261010;
const SIZES = values.quick
  ? { launched: 100, stock: 10, carts: 300, controlCarts: 120, hotSeconds: 3, customers: 100, cap: 10, perCustomer: 40 }
  : { launched: 1000, stock: 100, carts: 10000, controlCarts: 600, hotSeconds: 30, customers: 1000, cap: 100, perCustomer: 300 };

async function withPool(url, size, fn) {
  const pool = createPool(url, size);
  try {
    return await fn(pool);
  } finally {
    await pool.end();
  }
}

function writeNotRun(reason) {
  const notRun = section.checks
    .filter((check) => check.kind !== 'informational')
    .map((check) => ({ id: check.id, reason }));
  const results = buildResults({
    spike: '10', section, notRun, environment: captureEnvironment({ cwd: process.cwd() }),
    seed: SEED, quick: values.quick, notes: [reason]
  });
  writeResults(resultsPath, results, { force: values.quick || values.force });
}

async function main() {
  const startedAt = new Date();
  if (!(await isPgAvailable())) {
    writeNotRun('PostgreSQL is not reachable; start it with infra/pg-up.sh');
    console.error('not run: PostgreSQL is not reachable');
    process.exit(2);
  }
  const environment = { ...captureEnvironment({ cwd: process.cwd() }), postgres_version: await pgServerVersion() };
  const db = await createScratchDb('stock');
  try {
    const prepared = await prepareStockDb(db.url);
    const contention = await withPool(db.url, 100, (pool) => stockContention(pool, { launched: SIZES.launched, stock: SIZES.stock }));
    const carts = await withPool(db.url, 100, (pool) =>
      randomCarts(pool, { carts: SIZES.carts, clients: 100, variants: 50, stock: 200, seed: SEED })
    );
    const control = await withPool(db.url, 100, (pool) =>
      randomCarts(pool, {
        carts: SIZES.controlCarts, clients: 100, variants: 5, stock: 1_000_000, minLines: 2, maxLines: 5,
        seed: SEED + 1, ordered: false, holdMs: 2, maxRetries: 0
      })
    );
    const hot = await withPool(db.url, 200, (pool) => hotRow(pool, { clients: 200, seconds: SIZES.hotSeconds }));
    const cap = await withPool(db.url, 100, (pool) => promoCap(pool, { customers: SIZES.customers, maxUses: SIZES.cap }));
    const each = await withPool(db.url, 100, (pool) => promoPerCustomer(pool, { customers: SIZES.perCustomer, attempts: 5 }));

    const metrics = {
      's10.units_reserved_stock_100': { value: contention.units_reserved, unit: 'units' },
      's10.oversell_units': { value: contention.oversell_units + carts.oversell_units + hot.oversell_units, unit: 'units' },
      's10.unresolved_deadlocks': { value: carts.unresolved_deadlocks + contention.unresolved_deadlocks, unit: 'carts' },
      's10.hot_sku_reservations_per_second': { value: Math.round(hot.per_second * 10) / 10, unit: 'reservations/s' },
      's10.promo_redemptions_at_cap': { value: cap.redemptions, unit: 'redemptions' },
      's10.promo_over_redemptions': { value: cap.over_redemptions, unit: 'redemptions' },
      's10.promo_per_customer_violations': { value: each.per_customer_violations, unit: 'customers' },
      's10.concurrent_checkouts_launched': { value: contention.launched, unit: 'checkouts' },
      's10.carts_run': { value: carts.carts, unit: 'carts' },
      's10.unordered_control_deadlocks': { value: control.deadlocks_seen, unit: 'deadlocks' },
      's10.deadlock_retries_total': { value: carts.retries + contention.retries, unit: 'retries' },
      's10.hot_sku_p95_ms': { value: Math.round(hot.p95_ms * 10) / 10, unit: 'ms' }
    };
    const notes = [
      `guarded increment primitive the data API must offer: ${GUARDED_INCREMENT_SHAPE}`,
      `random carts: ${carts.succeeded} reserved, ${carts.insufficient_stock} refused for stock, ${carts.unresolved_deadlocks} unresolved deadlocks`,
      `unordered control: ${control.unresolved_deadlocks} of ${control.carts} carts failed on a deadlock (no retries)`,
      `hot SKU: ${hot.committed} reservations committed, ${hot.failed} failed`,
      `deadlock detector delay shortened for the scratch database: ${prepared.deadlockTuned}`
    ];
    const results = buildResults({
      spike: '10', section, metrics, environment, seed: SEED, quick: values.quick, notes, startedAt, finishedAt: new Date()
    });
    writeResults(resultsPath, results, { force: values.quick || values.force });
    console.log(JSON.stringify({ mechanical_verdict: results.mechanical_verdict, quick: results.quick }));
  } finally {
    await db.drop();
  }
}

main().catch((error) => {
  console.error(`harness error: ${error?.message ?? 'unknown'}`);
  process.exit(1);
});