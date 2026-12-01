// UNTESTED DRAFT
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { mulberry32, shuffle } from '../lib/rng.mjs';

// The one primitive the data API has to offer, in one line (copied into the verdict notes).
export const GUARDED_INCREMENT_SHAPE =
  'update <table> set <counter> = <counter> + :n where <key> = :k and <limit> - <counter> >= :n returning <key>; one statement, atomic, inside a caller-owned transaction that spans several tables';

export const RETRYABLE_CODES = new Set(['40P01', '40001']);

// The guarded conditional increment: reserves only when on hand minus reserved covers the quantity.
export async function claimStock(client, variantId, qty) {
  const result = await client.query(
    'update inventory_balance set reserved = reserved + $2 where variant_id = $1 and on_hand - reserved >= $2 returning variant_id',
    [variantId, qty]
  );
  return result.rowCount === 1;
}

export async function releaseStock(client, variantId, qty) {
  const result = await client.query(
    'update inventory_balance set reserved = reserved - $2 where variant_id = $1 and reserved >= $2 returning variant_id',
    [variantId, qty]
  );
  return result.rowCount === 1;
}

// Merges duplicate variants, then sorts by variant id (ordered) or shuffles (the deadlock control).
export function arrangeLines(lines, { ordered = true, rng = mulberry32(1) } = {}) {
  const merged = new Map();
  for (const line of lines) merged.set(line.variantId, (merged.get(line.variantId) ?? 0) + line.qty);
  const list = [...merged.entries()].map(([variantId, qty]) => ({ variantId, qty }));
  if (!ordered) return shuffle(rng, list);
  return list.sort((a, b) => (a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0));
}

// Runs inside a transaction owned by the caller. Returns { ok: true, reservations } or { ok: false, reason }.
export async function reserveLines(client, cartId, lines, { ordered = true, rng, holdMs = 0, state = 'held' } = {}) {
  const reservations = [];
  for (const line of arrangeLines(lines, { ordered, rng })) {
    if (!(await claimStock(client, line.variantId, line.qty))) {
      return { ok: false, reason: 'insufficient_stock', variantId: line.variantId };
    }
    const id = randomUUID();
    await client.query(
      'insert into reservations (id, cart_id, variant_id, qty, state) values ($1, $2, $3, $4, $5)',
      [id, cartId, line.variantId, line.qty, state]
    );
    await client.query(
      "insert into inventory_ledger (variant_id, kind, qty, cart_id) values ($1, 'reserve', $2, $3)",
      [line.variantId, line.qty, cartId]
    );
    reservations.push({ id, variantId: line.variantId, qty: line.qty });
    if (holdMs > 0) await sleep(holdMs);
  }
  return { ok: true, reservations };
}

function backoffMs(rng, attempt) {
  return Math.min(200, Math.floor(2 + rng() * 10 * 2 ** attempt));
}

// One transaction per cart. A deadlock or serialization failure is retried up to maxRetries times with
// jittered backoff; a cart that still fails counts as an unresolved deadlock (reason 'deadlock').
export async function reserveCart(pool, cart, { ordered = true, maxRetries = 5, rng = mulberry32(1), holdMs = 0 } = {}) {
  let retries = 0;
  let deadlocks = 0;
  for (let attempt = 0; ; attempt += 1) {
    const client = await pool.connect();
    let failure = null;
    try {
      await client.query('begin');
      const result = await reserveLines(client, cart.cartId, cart.lines, { ordered, rng, holdMs });
      if (!result.ok) {
        await client.query('rollback');
        return { ok: false, reason: result.reason, retries, deadlocks };
      }
      await client.query('commit');
      return { ok: true, reservations: result.reservations, retries, deadlocks };
    } catch (error) {
      await client.query('rollback').catch(() => {});
      if (!RETRYABLE_CODES.has(error?.code)) throw error;
      failure = error;
    } finally {
      client.release();
    }
    deadlocks += 1;
    if (failure === null || attempt >= maxRetries) return { ok: false, reason: 'deadlock', retries, deadlocks };
    retries += 1;
    await sleep(backoffMs(rng, attempt));
  }
}