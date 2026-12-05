// UNTESTED DRAFT
import { createHash, randomUUID } from 'node:crypto';

// Keys are a hash of the cart id and the step name, so every call for the same step is idempotent.
export function idemKey(cartId, step) {
  return createHash('sha256').update(`${cartId}:${step}`).digest('hex').slice(0, 32);
}

// The fake provider keeps its state in `fp_charges` and reads virtual time from `runs`.
// Authorization takes virtual time: a charge is 'pending' until its ready time, then 'authorized'.
// Pass a pool that is separate from the one the checkout transactions use.
export function createProvider(pool, runId) {
  async function status(key) {
    const result = await pool.query(
      `select f.status, f.ready_at_vms, f.updated_at_vms, r.now_ms
         from fp_charges f join runs r on r.run_id = f.run_id where f.idempotency_key = $1`,
      [key]
    );
    if (result.rowCount === 0) return { status: 'unknown' };
    const row = result.rows[0];
    const ready = Number(row.ready_at_vms);
    if (row.status === 'authorized' && ready > Number(row.now_ms)) return { status: 'pending', ready_at_vms: ready };
    return { status: row.status, ready_at_vms: ready, updated_at_vms: Number(row.updated_at_vms) };
  }

  async function authorize({ cartId, key, amount, latencyMs }) {
    await pool.query(
      `insert into fp_charges (id, run_id, cart_id, idempotency_key, amount, status, created_at_vms, ready_at_vms, updated_at_vms)
       select $1::uuid, $2::text, $3::uuid, $4::text, $5::bigint, 'authorized', r.now_ms, r.now_ms + $6::bigint, r.now_ms
         from runs r where r.run_id = $2::text
       on conflict (idempotency_key) do nothing`,
      [randomUUID(), runId, cartId, key, amount, latencyMs]
    );
    return status(key);
  }

  async function capture(key) {
    const result = await pool.query(
      `update fp_charges f set status = 'captured', updated_at_vms = r.now_ms
         from runs r
        where r.run_id = f.run_id and f.idempotency_key = $1 and f.status = 'authorized' and f.ready_at_vms <= r.now_ms
        returning f.id`,
      [key]
    );
    if (result.rowCount === 1) return { ok: true };
    const current = await status(key);
    return { ok: current.status === 'captured', status: current.status };
  }

  // Voiding a charge that does not exist yet records a voided tombstone, so a late authorization stays voided.
  async function voidCharge(key, { cartId, amount = 0 }) {
    const result = await pool.query(
      `update fp_charges f set status = 'voided', updated_at_vms = r.now_ms
         from runs r
        where r.run_id = f.run_id and f.idempotency_key = $1 and f.status = 'authorized'
        returning f.id`,
      [key]
    );
    if (result.rowCount === 1) return { ok: true };
    await pool.query(
      `insert into fp_charges (id, run_id, cart_id, idempotency_key, amount, status, created_at_vms, ready_at_vms, updated_at_vms)
       select $1::uuid, $2::text, $3::uuid, $4::text, $5::bigint, 'voided', r.now_ms, r.now_ms, r.now_ms
         from runs r where r.run_id = $2::text
       on conflict (idempotency_key) do nothing`,
      [randomUUID(), runId, cartId, key, amount]
    );
    const current = await status(key);
    return { ok: current.status === 'voided', status: current.status };
  }

  return { authorize, status, capture, void: voidCharge };
}