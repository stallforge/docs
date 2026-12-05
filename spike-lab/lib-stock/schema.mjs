// UNTESTED DRAFT
import { randomUUID } from 'node:crypto';
import { createPool } from '../lib/pgtest.mjs';

export const SCHEMA_SQL = `
create table if not exists inventory_balance (
  variant_id uuid primary key,
  on_hand int not null,
  reserved int not null,
  check (reserved >= 0 and reserved <= on_hand)
);
create table if not exists inventory_ledger (
  id bigserial primary key,
  variant_id uuid not null,
  kind text not null,
  qty int not null,
  cart_id uuid not null,
  at timestamptz not null default now()
);
create table if not exists reservations (
  id uuid primary key,
  cart_id uuid not null,
  variant_id uuid not null,
  qty int not null,
  state text not null
);
create table if not exists promotions (
  code text primary key,
  max_uses int not null,
  used int not null default 0,
  per_customer_limit int not null,
  check (used <= max_uses)
);
create table if not exists promotion_redemptions (
  id uuid primary key,
  code text not null,
  customer_id uuid not null,
  cart_id uuid not null
);
create table if not exists promotion_customer_use (
  code text not null,
  customer_id uuid not null,
  used int not null,
  primary key (code, customer_id)
);
`;

// Creates the tables (plus optional extra SQL) in the database behind `url`, and shortens the
// deadlock detector delay for that database so a deadlock is reported quickly instead of after one second.
// The shortening needs a privileged role; when it is refused the run still works, only slower.
export async function prepareStockDb(url, { extraSql = '' } = {}) {
  const pool = createPool(url, 1);
  let deadlockTuned = false;
  try {
    await pool.query(SCHEMA_SQL);
    if (extraSql !== '') await pool.query(extraSql);
    const current = await pool.query('select current_database() as name');
    const name = String(current.rows[0].name);
    if (!/^spike_[a-z0-9_]+$/.test(name)) throw new Error('refusing to tune a database that is not a scratch database');
    try {
      await pool.query(`alter database "${name}" set deadlock_timeout = '50ms'`);
      deadlockTuned = true;
    } catch {
      deadlockTuned = false;
    }
  } finally {
    await pool.end();
  }
  return { deadlockTuned };
}

export async function seedVariants(pool, count, stock) {
  const ids = Array.from({ length: count }, () => randomUUID());
  await pool.query(
    'insert into inventory_balance (variant_id, on_hand, reserved) select v, $2::int, 0 from unnest($1::uuid[]) as v',
    [ids, stock]
  );
  return ids;
}