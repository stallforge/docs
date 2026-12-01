# Verdict: spike 10 Atomic stock reservation, deadlock order, hot row, promo caps

## Hypothesis
A conditional update on a balance row reserves stock without overselling under 1,000 concurrent checkouts; ordered row locking with bounded retry leaves zero unresolved deadlocks across 10,000 random multi-line carts; one hot SKU sustains at least 50 reservations per second; promotion redemption caps are exact.

## Threshold
Check ids from `thresholds.json` (section 10): `s10.units_reserved_stock_100`, `s10.oversell_units`, `s10.unresolved_deadlocks`, `s10.hot_sku_reservations_per_second`, `s10.promo_redemptions_at_cap`, `s10.promo_over_redemptions`, `s10.promo_per_customer_violations` (thresholds); `s10.concurrent_checkouts_launched`, `s10.carts_run`, `s10.unordered_control_deadlocks` (validity); `s10.deadlock_retries_total`, `s10.hot_sku_p95_ms` (informational). The numbers live only in `thresholds.json`.

## Method
PostgreSQL 18 scratch database. Reservation is one transaction per cart: lines sorted by variant id, each line a guarded conditional increment (`update inventory_balance set reserved = reserved + n where variant_id = k and on_hand - reserved >= n returning variant_id`), a reservation row and a ledger row; zero rows rolls the whole cart back; deadlock or serialization failures are retried up to five times with jittered backoff. Scenarios: 1,000 single-unit checkouts launched at once on stock 100 (pool of 100); 10,000 seeded random carts of two to six lines over 50 variants of stock 200 with 100 clients; the control locks lines in random order on five hot variants with no retry and must show at least one deadlock; one variant with 1,000,000 units and 200 closed-loop clients for 30 seconds; a promotion with a cap of 100 and 1,000 concurrent customers; a per-customer limit of one with five concurrent attempts for each of 300 customers. After every stock scenario the balance row, the sum of reservations and the sum of ledger rows are compared; each unit of disagreement counts as an oversell unit.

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
- fs_free_mb: 23522
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 7921c607d807b84b429b32b35721ca5323600b66
- postgres_version: 18.7 (Debian 18.7-1.pgdg13+5)

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s10.units_reserved_stock_100 | threshold | eq | 100 | 100 | units | true |
| s10.oversell_units | threshold | eq | 0 | 0 | units | true |
| s10.unresolved_deadlocks | threshold | eq | 0 | 0 | carts | true |
| s10.hot_sku_reservations_per_second | threshold | gte | 50 | 528.8 | reservations/s | true |
| s10.promo_redemptions_at_cap | threshold | eq | 100 | 100 | redemptions | true |
| s10.promo_over_redemptions | threshold | eq | 0 | 0 | redemptions | true |
| s10.promo_per_customer_violations | threshold | eq | 0 | 0 | customers | true |
| s10.concurrent_checkouts_launched | validity | eq | 1000 | 1000 | checkouts | true |
| s10.carts_run | validity | eq | 10000 | 10000 | carts | true |
| s10.unordered_control_deadlocks | validity | gte | 1 | 582 | deadlocks | true |
| s10.deadlock_retries_total | informational | record | null | 0 | retries | true |
| s10.hot_sku_p95_ms | informational | record | null | 1116.8 | ms | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- CDM-05
- COR-11
- the SDK data API shape

## Fallback
Widen the restricted data API with a guarded conditional-update primitive. Never give the inventory plugin a private database back door.

Fallback triggered: no

## Notes
Guarded conditional update shape recorded in notes/metrics; SDK data API must expose that primitive without a private database back door.

