<!-- UNTESTED DRAFT -->
# Checkout completion races with a fake async payment provider

## Hypothesis
With one idempotent `completeCart(cartId)` serialized by a row lock on the cart, called by both the browser path and the webhook path, an extended `payment_pending` hold that the expiry sweeper skips, a void when stock cannot be committed, and a reconciliation job, 1,000 randomized runs per scenario give zero duplicate orders, zero double charges, no oversold stock, and every paid-without-order cart resolved by reconciliation or void within 15 virtual minutes.

## Threshold
Check ids from `thresholds.json` (section 13): `s13.duplicate_orders`, `s13.double_charges`, `s13.paid_without_order_unresolved`, `s13.max_resolution_virtual_minutes`, `s13.oversold_units` (thresholds); `s13.runs_per_scenario_min`, `s13.scenarios_run`, `s13.real_sigkill_runs`, `s13.naive_control_duplicate_orders` (validity); `s13.voided_after_commit_failure`, `s13.resolved_by_reconciliation` (informational). The numbers live only in `thresholds.json`.

## Method
PostgreSQL 18 scratch database. Virtual time is a row per run in the `runs` table, so 15 minutes pass instantly and survive a killed process; nothing inside a run reads the real clock. The fake provider keeps its state in `fp_charges`, with idempotent operations keyed by a hash of the cart id and step name and a virtual authorization latency of 30 seconds to four minutes. `completeCart` locks the cart row, returns an existing order, reads the provider status, locks the reservation, re-claims released stock with the guarded conditional update from `lib-stock`, voids the authorization when that fails, and otherwise creates the single order (unique constraint on the cart id), commits the reservation and requests capture. The sweeper releases expired `held` reservations and skips `payment_pending`; with the extension flag on, authorization turns the reservation into `payment_pending`. Reconciliation runs every virtual minute. Scenario A: the hold expires mid-authorization and a rival cart takes the unit, with the extension on in half the runs. Scenario B: the webhook and the browser return arrive within 500 ms in a random order with duplicates, as concurrent calls with small real jitter. Scenario C: a real child process is killed with SIGKILL at one of five marker points. 1,000 seeded runs per scenario, 20 in parallel, each with its own cart and a variant of stock 1. The control runs a naive completion (no lock, no unique constraint) 200 times in scenario B and must produce a duplicate order.

## How to run
From the lab folder with the database up: `node spike-13-checkout-races/run.mjs` (add `--quick` for a smoke run that is never evidence). Exit 0 means it ran, 2 means not run (database unreachable), 1 means a harness error.

## Fallback
Serialize completion through a durable per-cart completion job with a single claimer instead of inline `completeCart`.