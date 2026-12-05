# Verdict: spike 13 Checkout completion races with a fake async payment provider

## Hypothesis
With one idempotent `completeCart(cartId)` serialized by a row lock on the cart, called by both the browser path and the webhook path, an extended `payment_pending` hold that the expiry sweeper skips, a void when stock cannot be committed, and a reconciliation job, 1,000 randomized runs per scenario give zero duplicate orders, zero double charges, no oversold stock, and every paid-without-order cart resolved by reconciliation or void within 15 virtual minutes.

## Threshold
Check ids from `thresholds.json` (section 13): `s13.duplicate_orders`, `s13.double_charges`, `s13.paid_without_order_unresolved`, `s13.max_resolution_virtual_minutes`, `s13.oversold_units` (thresholds); `s13.runs_per_scenario_min`, `s13.scenarios_run`, `s13.real_sigkill_runs`, `s13.naive_control_duplicate_orders` (validity); `s13.voided_after_commit_failure`, `s13.resolved_by_reconciliation` (informational). The numbers live only in `thresholds.json`.

## Method
PostgreSQL 18 scratch database. Virtual time is a row per run in the `runs` table, so 15 minutes pass instantly and survive a killed process; nothing inside a run reads the real clock. The fake provider keeps its state in `fp_charges`, with idempotent operations keyed by a hash of the cart id and step name and a virtual authorization latency of 30 seconds to four minutes. `completeCart` locks the cart row, returns an existing order, reads the provider status, locks the reservation, re-claims released stock with the guarded conditional update from `lib-stock`, voids the authorization when that fails, and otherwise creates the single order (unique constraint on the cart id), commits the reservation and requests capture. The sweeper releases expired `held` reservations and skips `payment_pending`; with the extension flag on, authorization turns the reservation into `payment_pending`. Reconciliation runs every virtual minute. Scenario A: the hold expires mid-authorization and a rival cart takes the unit, with the extension on in half the runs. Scenario B: the webhook and the browser return arrive within 500 ms in a random order with duplicates, as concurrent calls with small real jitter. Scenario C: a real child process is killed with SIGKILL at one of five marker points. 1,000 seeded runs per scenario, 20 in parallel, each with its own cart and a variant of stock 1. The control runs a naive completion (no lock, no unique constraint) 200 times in scenario B and must produce a duplicate order.

## Environment
- cpu_model: 12th Gen Intel(R) Core(TM) i7-1255U
- cpu_cores: 12
- memory_total_mb: 15218
- os_name: Ubuntu 26.04.1 LTS
- os_release: 7.0.0-44-generic
- kernel: Linux 7.0.0-44-generic
- arch: x64
- node_version: v26.13.0
- in_container: false
- cgroup_memory_limit_mb: null
- cgroup_cpu_max: null
- cgroup_cpu_quota_cores: null
- fs_type: ext2/ext3
- fs_free_mb: 23520
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 7921c607d807b84b429b32b35721ca5323600b66
- postgres_version: 18.7 (Debian 18.7-1.pgdg13+5)

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s13.duplicate_orders | threshold | eq | 0 | 0 | orders | true |
| s13.double_charges | threshold | eq | 0 | 0 | charges | true |
| s13.paid_without_order_unresolved | threshold | eq | 0 | 0 | carts | true |
| s13.max_resolution_virtual_minutes | threshold | lte | 15 | 6 | virtual minutes | true |
| s13.oversold_units | threshold | eq | 0 | 0 | units | true |
| s13.runs_per_scenario_min | validity | gte | 1000 | 1000 | runs | true |
| s13.scenarios_run | validity | eq | 3 | 3 | scenarios | true |
| s13.real_sigkill_runs | validity | gte | 1000 | 1000 | runs | true |
| s13.naive_control_duplicate_orders | validity | gte | 1 | 196 | orders | true |
| s13.voided_after_commit_failure | informational | record | null | 495 | carts | true |
| s13.resolved_by_reconciliation | informational | record | null | 611 | carts | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-17
- ORD-04
- D-76
- P-3

## Fallback
Serialize completion through a durable per-cart completion job with a single claimer instead of inline `completeCart`.

Fallback triggered: no

## Notes
One idempotent completeCart serialized by a row lock, with reconciliation and void, is the design these races support; fallback remains a durable per-cart completion job with a single claimer if the judge rejects.

