# 04-06 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (outbox, relay, providers, host seams). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| 04-03 / 04-05 interfaces (`runScoped`, `listScopes`, pg harness, `grantRuntimeRole`, `check:scope`) | match |
| Workspace contracts/plugin-sdk already linked | match |
| `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` for PostgreSQL 18 | match (Docker `sft-pg18-mono` on `127.0.0.1:55432`) |
| Assemble / loader wiring of outbox and relay deferred | match — host seams only |
| Polyrepo lock scoped columns (`0110`) not in this plan | match — unscoped `lock_leases` from `0080`; deferred `lock-scope` tests |

## Built

- Migration `0080_outbox_queue_locks` (outbox, processed ledger, queue, leases, cache invalidations, job ticks)
- `createOutbox` / `createRelay` with transactional append, ordered claim, backoff, dead parking, per-subscriber dedupe
- `createEvents` outbox path + `deliver`; `createJobs` `tickLock`; `createHostAreas` options `outbox`, `tickLock`, `areas`
- Database queue, lease locks, shared cache defaults; once-per-tick job claims on PostgreSQL
- Soak tool + analyze helpers; `docs/outbox-and-providers.md`; instance tables in `scope-tables.json`

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `f94cffb` | feat(events): add the domain event outbox and relay |
| `c5811ae` | test(events): cover relay ordering, retries, leases and concurrency |
| `411f58b` | feat(providers): add database queue, lease locks and shared cache |
| `d426400` | feat(host): run jobs once per tick and add outbox host seams |

Head before: `deb271a`. Pushed `active-dev` through `d426400`.

## Soak (5s)

```json
{"seconds":5,"writers":4,"scopes":2,"committed":795,"delivered":795,"redelivered":0,"pending":0,"dead":0,"done":1590,"lost":0,"order_violations":0,"p95_lag_ms":4957,"drained":true,"drain_ms":3129,"max_backlog_seen":932,"backlog_cap":800,"ok":true,"reasons":[]}
```

## Changes to drafted / polyrepo reference

- Kept unscoped `lock_leases` (plan `0080`); polyrepo scoped lock/`lock-scope` tests belong with later migration
- Added `test/support/wait.mjs` for concurrency polling (missing in monorepo)
- SDK areas without a built-in or `areas` handler fail `unavailable` (explicit `i18n` case)
- Workspace package pins left at 0.4.0; commit subjects shortened for commitlint
- Gaps G1–G4 documented in `docs/outbox-and-providers.md` (no plan/decision ids in repo text)

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Outbox + providers + host seams (with PG 18) | pass | 21 outbox + provider/host suites pass |
| Full `npm run check:all` / `npm test` with PG 18 | 608 pass, 0 fail, 1 skipped | — |
| lint / typecheck / brand / plan-ids / deps / routes / boundaries / scope / sqlite-api | pass | — |

## NOT RUN

- `PG_TEST_POOLED_URL` / PgBouncer concurrent migration case (variable unset) — 1 skipped
- Full `npm test` / `check:all` under Node 24.15 (affected suites only)
- `scripts/ci-local.sh` / full `act` gate
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Assemble / worker wiring of relay loop, prune schedule, `JOBS` mode (later plans)
- Scoped lock leases (`0110`) and `lock-scope` tests (later plan)

## Facts for the reader

| Item | Value |
|---|---|
| Head before | `deb271a` |
| Last SHA | `d426400` |
| Next | 04-07 |
