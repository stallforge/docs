// UNTESTED DRAFT
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { claimStock, releaseStock, reserveLines, RETRYABLE_CODES } from '../lib-stock/reserve.mjs';
import { idemKey } from './fake-provider.mjs';
import { MIN, vnow } from './virtual-time.mjs';

export const HOLD_MS = 15 * MIN;
export const SESSION_MS = 30 * MIN;
export const RECONCILE_AGE_MS = 5 * MIN;

// ctx = { pool, provider, runId, extension }. The provider has its own pool, so a transaction that waits on
// a row lock never needs a second connection from its own pool.

async function writeEvent(db, runId, cartId, kind, source, atMs) {
  await db.query('insert into events (run_id, cart_id, kind, source, at_vms) values ($1, $2, $3, $4, $5)', [runId, cartId, kind, source, atMs]);
}

// Reserves the stock with the guarded conditional update and a 15 virtual minute hold, and creates the payment session.
export async function startPayment(ctx, cart) {
  const client = await ctx.pool.connect();
  try {
    await client.query('begin');
    const now = await vnow(client, ctx.runId);
    await client.query(
      'insert into carts (cart_id, run_id, variant_id, qty, amount, status) values ($1, $2, $3, $4, $5, $6) on conflict do nothing',
      [cart.cartId, ctx.runId, cart.variantId, cart.qty, cart.amount, 'open']
    );
    const reserved = await reserveLines(client, cart.cartId, [{ variantId: cart.variantId, qty: cart.qty }]);
    if (!reserved.ok) {
      await client.query('rollback');
      return { ok: false, reason: reserved.reason };
    }
    await client.query('insert into reservation_hold (reservation_id, cart_id, expires_vms) values ($1, $2, $3)', [reserved.reservations[0].id, cart.cartId, now + HOLD_MS]);
    await client.query("insert into payment_sessions (cart_id, run_id, auth_key, state) values ($1, $2, $3, 'created')", [cart.cartId, ctx.runId, idemKey(cart.cartId, 'authorize')]);
    await client.query('commit');
    return { ok: true };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Marks the session as authorizing; with the extension flag on, the reservation becomes payment_pending for
// the provider session lifetime and the sweeper skips it.
export async function prepareAuthorization(ctx, cartId) {
  const client = await ctx.pool.connect();
  try {
    await client.query('begin');
    const now = await vnow(client, ctx.runId);
    const cart = await client.query('select amount from carts where cart_id = $1', [cartId]);
    await client.query("update payment_sessions set state = 'authorizing', started_vms = $2 where cart_id = $1", [cartId, now]);
    if (ctx.extension) {
      const moved = await client.query("update reservations set state = 'payment_pending' where cart_id = $1 and state = 'held' returning id", [cartId]);
      if (moved.rowCount > 0) await client.query('update reservation_hold set expires_vms = $2 where cart_id = $1', [cartId, now + SESSION_MS]);
    }
    await client.query('commit');
    return { key: idemKey(cartId, 'authorize'), amount: Number(cart.rows[0].amount) };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function beginAuthorization(ctx, cartId, latencyMs, hooks = {}) {
  const prepared = await prepareAuthorization(ctx, cartId);
  if (hooks.beforeProvider) await hooks.beforeProvider();
  const charge = await ctx.provider.authorize({ cartId, key: prepared.key, amount: prepared.amount, latencyMs });
  if (hooks.afterProvider) await hooks.afterProvider();
  return charge;
}

// The database records that the provider confirmed the authorization.
export async function recordAuthorized(ctx, cartId) {
  const now = await vnow(ctx.pool, ctx.runId);
  await ctx.pool.query(
    "update payment_sessions set state = 'authorized', authorized_vms = coalesce(authorized_vms, $2::bigint) where cart_id = $1",
    [cartId, now]
  );
}

async function completeOnce(ctx, cartId, opts) {
  const { pool, provider, runId } = ctx;
  const source = opts.source ?? 'browser';
  const client = await pool.connect();
  let committed = false;
  try {
    await client.query('begin');
    await client.query("set local lock_timeout = '10s'");
    const cartRes = await client.query('select cart_id, variant_id, qty, status from carts where cart_id = $1 for update', [cartId]);
    if (cartRes.rowCount === 0) {
      await client.query('rollback');
      return { kind: 'no_cart' };
    }
    const cart = cartRes.rows[0];
    const existing = await client.query('select id from orders where cart_id = $1', [cartId]);
    if (existing.rowCount > 0) {
      await client.query('commit');
      committed = true;
      return { kind: 'existing_order', orderId: existing.rows[0].id };
    }
    if (cart.status === 'failed_voided') {
      await client.query('commit');
      committed = true;
      return { kind: 'already_voided' };
    }
    const now = await vnow(client, runId);
    const key = idemKey(cartId, 'authorize');
    const charge = await provider.status(key);
    if (charge.status === 'unknown' || charge.status === 'pending') {
      await client.query('rollback');
      return { kind: charge.status };
    }
    const reservationRes = await client.query('select id, state from reservations where cart_id = $1 order by id for update', [cartId]);
    const reservation = reservationRes.rows[0];
    if (charge.status === 'voided') {
      await client.query("update carts set status = 'failed_voided' where cart_id = $1", [cartId]);
      if (reservation && (reservation.state === 'held' || reservation.state === 'payment_pending')) {
        await client.query("update reservations set state = 'released' where id = $1", [reservation.id]);
        await releaseStock(client, cart.variant_id, cart.qty);
        await client.query("insert into inventory_ledger (variant_id, kind, qty, cart_id) values ($1, 'release', $2, $3)", [cart.variant_id, cart.qty, cartId]);
      }
      await writeEvent(client, runId, cartId, 'charge_voided', source, now);
      await client.query('commit');
      committed = true;
      return { kind: 'voided' };
    }
    if (!reservation) throw new Error('no reservation for the cart');
    if (reservation.state === 'committed') throw new Error('reservation committed without an order');
    let reclaimed = false;
    if (reservation.state === 'released') {
      // The hold was released while the customer was paying: claim the stock again with the guarded update.
      const claimed = await claimStock(client, cart.variant_id, cart.qty);
      if (!claimed) {
        const voided = await provider.void(key, { cartId, amount: 0 });
        if (!voided.ok) throw new Error('the authorization could not be voided');
        await client.query("insert into inventory_ledger (variant_id, kind, qty, cart_id) values ($1, 'void_no_stock', $2, $3)", [cart.variant_id, cart.qty, cartId]);
        await client.query("update carts set status = 'failed_voided' where cart_id = $1", [cartId]);
        await writeEvent(client, runId, cartId, 'void_no_stock', source, now);
        await client.query('commit');
        committed = true;
        return { kind: 'voided_no_stock' };
      }
      reclaimed = true;
    }
    await client.query("update reservations set state = 'committed' where id = $1", [reservation.id]);
    await client.query('update inventory_balance set on_hand = on_hand - $2, reserved = reserved - $2 where variant_id = $1', [cart.variant_id, cart.qty]);
    await client.query("insert into inventory_ledger (variant_id, kind, qty, cart_id) values ($1, 'commit', $2, $3)", [cart.variant_id, cart.qty, cartId]);
    const orderId = randomUUID();
    await client.query('insert into orders (id, cart_id, run_id, created_at_vms) values ($1, $2, $3, $4)', [orderId, cartId, runId, now]);
    await client.query("update carts set status = 'completed' where cart_id = $1", [cartId]);
    await writeEvent(client, runId, cartId, 'order_created', source, now);
    if (opts.beforeCommit) await opts.beforeCommit();
    await client.query('commit');
    committed = true;
    if (opts.afterCommit) await opts.afterCommit();
    const captured = await provider.capture(key);
    return { kind: 'order_created', orderId, reclaimed, captured: captured.ok };
  } catch (error) {
    if (!committed) await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Idempotent completion serialized by the row lock on the cart. Called by the browser path, the webhook path
// and the reconciliation job. A deadlock or serialization failure is retried.
export async function completeCart(ctx, cartId, opts = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await completeOnce(ctx, cartId, opts);
    } catch (error) {
      if (!RETRYABLE_CODES.has(error?.code) || attempt >= 4) throw error;
      await sleep(5 + attempt * 5);
    }
  }
}

// The control: no row lock and no unique constraint, a check-then-insert with the provider round trip in between.
export async function naiveCompleteCart(ctx, cartId) {
  const client = await ctx.pool.connect();
  try {
    await client.query('begin');
    const existing = await client.query('select id from orders_naive where cart_id = $1', [cartId]);
    if (existing.rowCount > 0) {
      await client.query('commit');
      return { kind: 'existing_order' };
    }
    const key = idemKey(cartId, 'authorize');
    const charge = await ctx.provider.status(key);
    await sleep(1); // stands for the network round trip to a real provider
    if (charge.status !== 'authorized' && charge.status !== 'captured') {
      await client.query('rollback');
      return { kind: charge.status };
    }
    const now = await vnow(client, ctx.runId);
    await client.query('insert into orders_naive (id, cart_id, run_id, created_at_vms) values ($1, $2, $3, $4)', [randomUUID(), cartId, ctx.runId, now]);
    await client.query('commit');
    await ctx.provider.capture(key);
    return { kind: 'order_created' };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function onWebhook(ctx, event, complete = completeCart) {
  if (event?.type !== 'payment.authorized') return { kind: 'ignored' };
  return complete(ctx, event.cart_id, { source: 'webhook' });
}

// Releases expired holds. A payment_pending reservation is never released by the sweeper.
export async function sweepExpired(ctx) {
  const client = await ctx.pool.connect();
  try {
    await client.query('begin');
    const now = await vnow(client, ctx.runId);
    const due = await client.query(
      `select r.id, r.variant_id, r.qty, r.cart_id
         from reservations r
         join reservation_hold h on h.reservation_id = r.id
         join carts c on c.cart_id = r.cart_id
        where c.run_id = $1 and r.state = 'held' and h.expires_vms <= $2
          for update of r skip locked`,
      [ctx.runId, now]
    );
    for (const row of due.rows) {
      await client.query("update reservations set state = 'released' where id = $1", [row.id]);
      await releaseStock(client, row.variant_id, row.qty);
      await client.query("insert into inventory_ledger (variant_id, kind, qty, cart_id) values ($1, 'release', $2, $3)", [row.variant_id, row.qty, row.cart_id]);
    }
    await client.query('commit');
    return due.rowCount;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Resolves every authorized session older than five virtual minutes that has no order (order or void),
// and repeats an unfinished capture for a cart that already has an order.
export async function reconcile(ctx) {
  const { pool, provider, runId } = ctx;
  const now = await vnow(pool, runId);
  const open = await pool.query(
    `select s.cart_id, s.auth_key
       from payment_sessions s join carts c on c.cart_id = s.cart_id
      where s.run_id = $1 and s.state in ('authorizing', 'authorized') and c.status = 'open'
        and not exists (select 1 from orders o where o.cart_id = s.cart_id)`,
    [runId]
  );
  let resolved = 0;
  for (const row of open.rows) {
    const charge = await provider.status(row.auth_key);
    if (charge.status !== 'authorized' || charge.ready_at_vms > now - RECONCILE_AGE_MS) continue;
    try {
      const outcome = await completeCart(ctx, row.cart_id, { source: 'reconcile' });
      if (outcome.kind === 'order_created' || outcome.kind === 'voided_no_stock') resolved += 1;
    } catch (error) {
      if (error?.code !== '55P03') throw error; // lock timeout: try again on the next tick
    }
  }
  const unfinished = await pool.query(
    `select s.auth_key
       from payment_sessions s
       join orders o on o.cart_id = s.cart_id
       join fp_charges f on f.idempotency_key = s.auth_key
      where s.run_id = $1 and f.status = 'authorized'`,
    [runId]
  );
  for (const row of unfinished.rows) await provider.capture(row.auth_key);
  return { resolved };
}

export async function tick(ctx) {
  await sweepExpired(ctx);
  return reconcile(ctx);
}