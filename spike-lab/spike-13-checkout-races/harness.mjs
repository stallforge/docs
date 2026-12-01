// UNTESTED DRAFT
import { createPool } from '../lib/pgtest.mjs';
import { createProvider } from './fake-provider.mjs';
import { tick } from './checkout.mjs';
import { MIN, advanceTo, createRun } from './virtual-time.mjs';

export const INITIAL_STOCK = 1;

// Two pools: one for the checkout transactions, one for the fake provider.
export function createEnv(url) {
  const pool = createPool(url, 100);
  const providerPool = createPool(url, 40);
  return {
    url, pool, providerPool,
    async close() {
      await pool.end();
      await providerPool.end();
    }
  };
}

export async function makeCtx(env, runId, extension) {
  await createRun(env.pool, runId);
  return { pool: env.pool, provider: createProvider(env.providerPool, runId), runId, extension };
}

// Runs scheduled events and a sweeper plus reconciliation tick every virtual minute, in virtual time order.
export async function driveTimeline(ctx, events, endMs, { onTick, ticks = true } = {}) {
  const items = events.map((event) => ({ at: event.at, kind: 'event', event }));
  if (ticks) for (let t = MIN; t <= endMs; t += MIN) items.push({ at: t, kind: 'tick' });
  items.sort((a, b) => a.at - b.at || (a.kind === 'tick') - (b.kind === 'tick'));
  for (const item of items) {
    await advanceTo(ctx.pool, ctx.runId, item.at);
    if (item.kind === 'event') {
      await item.event.run();
    } else {
      await tick(ctx);
      if (onTick) await onTick(item.at);
    }
  }
}

// Charges that are not yet resolved: no order yet, or an order whose capture is still unfinished.
export async function pendingCount(pool, runId) {
  const result = await pool.query(
    `select count(*)::int as n from fp_charges f
      where f.run_id = $1 and f.status <> 'voided'
        and (not exists (select 1 from orders o where o.cart_id = f.cart_id) or f.status = 'authorized')`,
    [runId]
  );
  return result.rows[0].n;
}

// End-of-run checks, independent of the code under test.
export async function checkRun(pool, runId, { ordersTable = 'orders' } = {}) {
  const orders = ordersTable === 'orders_naive' ? 'orders_naive' : 'orders';
  const duplicates = await pool.query(
    `select count(*)::int as n from (select cart_id from ${orders} where run_id = $1 group by cart_id having count(*) > 1) t`,
    [runId]
  );
  const doubles = await pool.query(
    `select count(*)::int as n from (select cart_id from fp_charges where run_id = $1 and status <> 'voided' group by cart_id having count(*) > 1) t`,
    [runId]
  );
  const charges = await pool.query(
    `select f.status, f.ready_at_vms, f.updated_at_vms, o.created_at_vms as order_at
       from fp_charges f
       left join (select cart_id, min(created_at_vms) as created_at_vms from ${orders} group by cart_id) o on o.cart_id = f.cart_id
      where f.run_id = $1`,
    [runId]
  );
  let unresolved = 0;
  let uncaptured = 0;
  let maxResolutionMs = 0;
  for (const row of charges.rows) {
    let resolvedAt = null;
    if (row.status === 'voided') {
      resolvedAt = Number(row.updated_at_vms);
    } else if (row.order_at !== null) {
      resolvedAt = Number(row.order_at);
      if (row.status === 'authorized') uncaptured += 1;
    }
    if (resolvedAt === null) unresolved += 1;
    else maxResolutionMs = Math.max(maxResolutionMs, resolvedAt - Number(row.ready_at_vms));
  }
  const stock = await pool.query(
    `select b.on_hand, b.reserved,
            (select count(*)::int from ${orders} x join carts c on c.cart_id = x.cart_id where c.variant_id = b.variant_id) as sold,
            (select coalesce(sum(r.qty), 0)::int from reservations r where r.variant_id = b.variant_id and r.state in ('held', 'payment_pending')) as active
       from inventory_balance b
      where b.variant_id in (select variant_id from carts where run_id = $1)`,
    [runId]
  );
  let oversold = 0;
  for (const row of stock.rows) {
    oversold += Math.max(0, row.sold + row.active - INITIAL_STOCK);
    oversold += Math.max(0, INITIAL_STOCK - row.on_hand - row.sold);
    oversold += Math.abs(row.reserved - row.active);
  }
  const events = await pool.query(
    `select (count(*) filter (where kind = 'void_no_stock'))::int as voided,
            (count(*) filter (where source = 'reconcile' and kind in ('order_created', 'void_no_stock')))::int as reconciled
       from events where run_id = $1`,
    [runId]
  );
  return {
    duplicate_orders: duplicates.rows[0].n,
    double_charges: doubles.rows[0].n,
    unresolved,
    uncaptured,
    max_resolution_ms: maxResolutionMs,
    oversold_units: oversold,
    voided_no_stock: events.rows[0].voided,
    resolved_by_reconcile: events.rows[0].reconciled
  };
}