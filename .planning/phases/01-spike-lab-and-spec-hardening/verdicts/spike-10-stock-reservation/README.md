<!-- UNTESTED DRAFT -->
# Stock reservation, ordered locking, hot row and promotion caps

## Hypothesis
A conditional update on a balance row reserves stock without overselling under 1,000 concurrent checkouts; ordered row locking with bounded retry leaves zero unresolved deadlocks across 10,000 random multi-line carts; one hot SKU sustains at least 50 reservations per second; promotion redemption caps are exact.

## Threshold
Check ids from `thresholds.json` (section 10): `s10.units_reserved_stock_100`, `s10.oversell_units`, `s10.unresolved_deadlocks`, `s10.hot_sku_reservations_per_second`, `s10.promo_redemptions_at_cap`, `s10.promo_over_redemptions`, `s10.promo_per_customer_violations` (thresholds); `s10.concurrent_checkouts_launched`, `s10.carts_run`, `s10.unordered_control_deadlocks` (validity); `s10.deadlock_retries_total`, `s10.hot_sku_p95_ms` (informational). The numbers live only in `thresholds.json`.

## Method
PostgreSQL 18 scratch database. Reservation is one transaction per cart: lines sorted by variant id, each line a guarded conditional increment (`update inventory_balance set reserved = reserved + n where variant_id = k and on_hand - reserved >= n returning variant_id`), a reservation row and a ledger row; zero rows rolls the whole cart back; deadlock or serialization failures are retried up to five times with jittered backoff. Scenarios: 1,000 single-unit checkouts launched at once on stock 100 (pool of 100); 10,000 seeded random carts of two to six lines over 50 variants of stock 200 with 100 clients; the control locks lines in random order on five hot variants with no retry and must show at least one deadlock; one variant with 1,000,000 units and 200 closed-loop clients for 30 seconds; a promotion with a cap of 100 and 1,000 concurrent customers; a per-customer limit of one with five concurrent attempts for each of 300 customers. After every stock scenario the balance row, the sum of reservations and the sum of ledger rows are compared; each unit of disagreement counts as an oversell unit.

## How to run
From the lab folder with the database up: `node spike-10-stock-reservation/run.mjs` (add `--quick` for a smoke run that is never evidence). Exit 0 means it ran, 2 means not run (database unreachable), 1 means a harness error.

## Fallback
Widen the restricted data API with a guarded conditional-update primitive. Never give the inventory plugin a private database back door.