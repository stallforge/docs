// UNTESTED DRAFT
import { prepareStockDb } from '../lib-stock/schema.mjs';

// Tables added on top of the stock tables from lib-stock. `orders` has the unique constraint on the cart id;
// `orders_naive` has none and exists only for the control run.
export const CHECKOUT_SQL = `
create table if not exists runs (run_id text primary key, now_ms bigint not null);
create table if not exists carts (
  cart_id uuid primary key, run_id text not null, variant_id uuid not null,
  qty int not null, amount bigint not null, status text not null
);
create table if not exists payment_sessions (
  cart_id uuid primary key, run_id text not null, auth_key text not null, state text not null,
  started_vms bigint, authorized_vms bigint
);
create table if not exists orders (
  id uuid primary key, cart_id uuid not null unique, run_id text not null, created_at_vms bigint not null
);
create table if not exists orders_naive (
  id uuid primary key, cart_id uuid not null, run_id text not null, created_at_vms bigint not null
);
create table if not exists fp_charges (
  id uuid primary key, run_id text not null, cart_id uuid not null, idempotency_key text not null unique,
  amount bigint not null, status text not null check (status in ('authorized', 'captured', 'voided')),
  created_at_vms bigint not null, ready_at_vms bigint not null, updated_at_vms bigint not null
);
create table if not exists reservation_hold (
  reservation_id uuid primary key, cart_id uuid not null, expires_vms bigint not null
);
create table if not exists events (
  id bigserial primary key, run_id text not null, cart_id uuid not null, kind text not null,
  source text not null, at_vms bigint not null
);
create index if not exists carts_run on carts (run_id);
create index if not exists events_run on events (run_id);
create index if not exists charges_run on fp_charges (run_id);
create index if not exists reservations_cart on reservations (cart_id);
`;

export function prepareCheckoutDb(url) {
  return prepareStockDb(url, { extraSql: CHECKOUT_SQL });
}