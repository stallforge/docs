// UNTESTED DRAFT
import { randomUUID } from 'node:crypto';
import { mulberry32, int, shuffle } from '../lib/rng.mjs';
import { percentile } from '../lib/stats.mjs';
import { reserveCart } from '../lib-stock/reserve.mjs';
import { seedVariants } from '../lib-stock/schema.mjs';

// Independent audit: the balance row, the sum of reservations and the sum of ledger rows must agree,
// and reserved must never exceed on hand. Every disagreement unit counts as an oversell unit.
export async function auditStock(pool, variantIds) {
  const result = await pool.query(
    `select b.on_hand, b.reserved,
            coalesce((select sum(qty) from reservations r where r.variant_id = b.variant_id), 0)::int as reservation_sum,
            coalesce((select sum(qty) from inventory_ledger l where l.variant_id = b.variant_id and l.kind = 'reserve'), 0)::int as ledger_sum
       from inventory_balance b where b.variant_id = any($1::uuid[])`,
    [variantIds]
  );
  let oversell = 0;
  let reserved = 0;
  for (const row of result.rows) {
    reserved += row.reserved;
    oversell += Math.max(0, row.reserved - row.on_hand);
    oversell += Math.max(0, row.reservation_sum - row.on_hand);
    oversell += Math.abs(row.reserved - row.reservation_sum);
    oversell += Math.abs(row.reserved - row.ledger_sum);
  }
  return { units_reserved: reserved, oversell_units: oversell };
}

// Many checkouts of one unit each launched at once against one SKU.
export async function stockContention(pool, { launched = 1000, stock = 100 } = {}) {
  const [variantId] = await seedVariants(pool, 1, stock);
  const results = await Promise.all(
    Array.from({ length: launched }, (_, i) =>
      reserveCart(pool, { cartId: randomUUID(), lines: [{ variantId, qty: 1 }] }, { rng: mulberry32(100 + i) })
    )
  );
  const audit = await auditStock(pool, [variantId]);
  return {
    launched,
    succeeded: results.filter((r) => r.ok).length,
    insufficient_stock: results.filter((r) => !r.ok && r.reason === 'insufficient_stock').length,
    unresolved_deadlocks: results.filter((r) => !r.ok && r.reason === 'deadlock').length,
    retries: results.reduce((sum, r) => sum + r.retries, 0),
    ...audit
  };
}

// Random multi-line carts from a set of variants, a fixed number of concurrent clients, seeded.
// ordered = false is the control: lines are locked in random order, no retry, small hold between lines.
export async function randomCarts(pool, options = {}) {
  const {
    carts = 10000, clients = 100, variants = 50, stock = 200, minLines = 2, maxLines = 6,
    seed = 2002, ordered = true, holdMs = 0, maxRetries = 5
  } = options;
  const ids = await seedVariants(pool, variants, stock);
  const rng = mulberry32(seed);
  const plan = Array.from({ length: carts }, () => {
    const count = Math.min(variants, int(rng, minLines, maxLines));
    return {
      cartId: randomUUID(),
      lines: shuffle(rng, ids).slice(0, count).map((variantId) => ({ variantId, qty: 1 }))
    };
  });
  const tally = { carts, succeeded: 0, insufficient_stock: 0, unresolved_deadlocks: 0, retries: 0, deadlocks_seen: 0 };
  let next = 0;
  async function worker() {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= plan.length) return;
      const outcome = await reserveCart(pool, plan[index], { ordered, holdMs, maxRetries, rng: mulberry32(seed + 1 + index) });
      tally.retries += outcome.retries;
      tally.deadlocks_seen += outcome.deadlocks;
      if (outcome.ok) tally.succeeded += 1;
      else if (outcome.reason === 'insufficient_stock') tally.insufficient_stock += 1;
      else tally.unresolved_deadlocks += 1;
    }
  }
  await Promise.all(Array.from({ length: clients }, () => worker()));
  return { ...tally, ...(await auditStock(pool, ids)) };
}

// One hot SKU, closed-loop clients, each doing a full reservation transaction, for a fixed time.
export async function hotRow(pool, { clients = 200, seconds = 30, stock = 1_000_000 } = {}) {
  const [variantId] = await seedVariants(pool, 1, stock);
  const latencies = [];
  let failed = 0;
  const startedAt = performance.now();
  const deadline = startedAt + seconds * 1000;
  let lastDone = startedAt;
  async function client(id) {
    const rng = mulberry32(7000 + id);
    while (performance.now() < deadline) {
      const t0 = performance.now();
      const outcome = await reserveCart(pool, { cartId: randomUUID(), lines: [{ variantId, qty: 1 }] }, { rng });
      const t1 = performance.now();
      if (outcome.ok) {
        latencies.push(t1 - t0);
        lastDone = t1;
      } else {
        failed += 1;
      }
    }
  }
  await Promise.all(Array.from({ length: clients }, (_, i) => client(i)));
  const elapsedSeconds = Math.max(0.001, lastDone - startedAt) / 1000;
  const audit = await auditStock(pool, [variantId]);
  return {
    committed: latencies.length,
    failed,
    per_second: latencies.length / elapsedSeconds,
    p95_ms: percentile(latencies, 95),
    ...audit
  };
}