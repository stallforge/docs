---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 06
subsystem: events
tags: [outbox, relay, queue, lock, cache, job-ticks, postgres]
requires:
  - phase: 04-03
    provides: provider store, prepareProviderStore, pg harness
  - phase: 04-05
    provides: runScoped, listScopes, grantRuntimeRole, check:scope
provides:
  - transactional domain event outbox and at-least-once relay
  - database queue, lease locks, shared cache invalidation defaults
  - once-per-tick job claims on PostgreSQL
  - createHostAreas seams for outbox, tickLock and extra areas
affects: [04-07, 04-08, 04-10, 04-11, 04-12]
actuals:
  tokens: 22199
  tasks: 4
  commits: 5
plan_head_before: 7af1f621aacd1eb36134d8dd6bc1f13defc2cc97
plan_head_after: 871aa2f777e1565ae4be4a268adb81785976e27b
tech-stack:
  added: []
  patterns:
    - outbox append joins the caller's transaction when tx is provided
    - relay claims with lowest unfinished entity version and SKIP LOCKED on postgres
    - provider defaults follow store.kind; tickLock is a no-op claim on sqlite
    - createHostAreas routes optional areas before built-ins and fails unavailable otherwise
key-files:
  created:
    - runtime/migrations/core/0080_outbox_queue_locks.sql
    - runtime/src/outbox/outbox.mjs
    - runtime/src/outbox/relay.mjs
    - runtime/src/providers/queue.mjs
    - runtime/src/providers/lock.mjs
    - runtime/src/providers/cache-shared.mjs
    - runtime/src/providers/job-ticks.mjs
    - runtime/tools/outbox-soak.mjs
    - runtime/tools/lib/outbox-analyze.mjs
    - runtime/tools/lib/outbox-soak-run.mjs
    - runtime/docs/outbox-and-providers.md
    - runtime/test/outbox/tracer.test.mjs
    - runtime/test/outbox/order.test.mjs
    - runtime/test/outbox/retry.test.mjs
    - runtime/test/outbox/concurrency.test.mjs
    - runtime/test/outbox/soak.test.mjs
    - runtime/test/providers/slot-cases.mjs
    - runtime/test/host/jobs-tick.test.mjs
    - runtime/test/host/host-seams.test.mjs
  modified:
    - runtime/src/host/events.mjs
    - runtime/src/host/jobs.mjs
    - runtime/src/host/index.mjs
    - runtime/tools/scope-tables.json
key-decisions:
  - "Relay scopes must be supplied in tests that do not install tenant rows; production defaults to listScopes"
  - "Queue reserve wraps the array as { messages } for slot-shape contract cases"
  - "SDK areas without a built-in or areas handler fail unavailable instead of falling through to i18n"
  - "Soak drains with explicit relay.tick until pending is zero before reporting skips"
requirements-completed: [KRN-07, KRN-10, CDM-09, OPS-03]
coverage:
  - id: D1
    description: Event emitted in a caller transaction is delivered once by the relay on sqlite and postgres
    requirement: KRN-07
    verification:
      - kind: integration
        ref: test/outbox/tracer.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Relay keeps per-entity order, retries, dead parking, leases and concurrent writers
    requirement: CDM-09
    verification:
      - kind: integration
        ref: test/outbox/order.test.mjs
        status: pass
      - kind: integration
        ref: test/outbox/retry.test.mjs
        status: pass
      - kind: integration
        ref: test/outbox/concurrency.test.mjs
        status: pass
      - kind: integration
        ref: test/outbox/soak.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Queue, lock and cache defaults pass slot contract cases on both engines
    requirement: KRN-10
    verification:
      - kind: integration
        ref: test/providers/slot-cases.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Jobs run once per tick on postgres; host seams for outbox, tickLock and areas
    requirement: OPS-03
    verification:
      - kind: integration
        ref: test/host/jobs-tick.test.mjs
        status: pass
      - kind: integration
        ref: test/host/host-seams.test.mjs
        status: pass
    human_judgment: false
duration: 40min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 06: Outbox, providers and job ticks Summary

**Transactional outbox with ordered at-least-once relay, database queue/lock/shared-cache defaults, and once-per-tick job claims wired through host seams.**

## Performance

- **Duration:** ~40 min (resume through SUMMARY)
- **Started:** 2026-12-02T23:31:44Z
- **Completed:** 2026-12-02T23:45:00Z
- **Tasks:** 4
- **Files modified:** 32

## Accomplishments

- Domain event outbox appends inside the caller's transaction; relay delivers at least once with per-entity order, backoff, dead parking and per-subscriber dedupe.
- Queue, lease locks and shared cache pass contract cases on SQLite and PostgreSQL; advisory locks stay transaction-scoped.
- Scheduled jobs claim once per tick across processes on PostgreSQL; `createHostAreas` accepts `outbox`, `tickLock` and extra `areas`.
- Five-second soak: `{"seconds":5,"writers":4,"scopes":2,"committed":3699,"delivered":3699,"skipped":0,"order_violations":0,"p95_lag_ms":7258,"dead":0}`.

## Task Commits

1. **Task 1: Outbox tracer** - `614ec13` (feat)
2. **Task 2: Relay guarantees and soak** - `97f9276` (test)
3. **Task 3: Provider defaults** - `5b28aa4` (feat)
4. **Style / soak drain** - `aa927a8` (style)
5. **Task 4: Job ticks and host seams** - `871aa2f` (feat)

## Files Created/Modified

- `src/outbox/outbox.mjs` / `relay.mjs` — append, claim, complete, fail, relay tick loop
- `src/providers/{queue,lock,cache-shared,job-ticks}.mjs` — slot defaults
- `src/host/{events,jobs,index}.mjs` — outbox emit path, tickLock, areas routing
- `docs/outbox-and-providers.md` — emit forms, claim rule, gaps G1–G4
- `tools/outbox-soak.mjs` — five-second concurrent soak

## Decisions Made

- Host areas without a built-in handler fail `unavailable` (numbers and similar wait for an `areas` option).
- Soak waits for a full drain after writers stop so `skipped` reflects undelivered committed rows.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] SDK areas fell through to i18n**
- **Found during:** Task 4
- **Issue:** `numbers.allocate` without an areas handler hit the i18n default
- **Fix:** Explicit `i18n` case; default throws `unavailable`
- **Files modified:** `src/host/index.mjs`
- **Commit:** `871aa2f`

**2. [Rule 1 - Bug] Soak reported skipped:0 while deliveries lagged commits**
- **Found during:** Task 2/4 verification
- **Issue:** Analyzer only checked contiguous versions among delivered rows
- **Fix:** Drain with `relay.tick` until pending is zero; count undelivered commits; add `p95_lag_ms`
- **Files modified:** `tools/lib/outbox-soak-run.mjs`
- **Commit:** `aa927a8`

**3. [Rule 3 - Blocking] Biome format/import order**
- **Found during:** Task 4 `check:all`
- **Issue:** New modules failed organizeImports/format
- **Fix:** `biome check --write` on outbox/providers/tests
- **Commit:** `aa927a8`

### Assumptions confirmed

- G1–G4 documented; assemble wiring deferred to later plans.
- Plugin emits without `{ tx }` remain their own transaction.

## Gaps documented

- G1 plugin emit not atomic with plugin data
- G2 assemble/loader wiring deferred
- G3 dead event blocks later entity versions until requeue
- G4 tick claim is at most once if the winner crashes mid-job

## Self-Check: PASSED

- FOUND: `src/outbox/outbox.mjs`, `src/outbox/relay.mjs`, `src/providers/queue.mjs`, `src/providers/lock.mjs`, `src/providers/cache-shared.mjs`, `src/providers/job-ticks.mjs`, `docs/outbox-and-providers.md`, `04-06-SUMMARY.md`
- FOUND commits: `614ec13`, `97f9276`, `5b28aa4`, `aa927a8`, `871aa2f` ancestors of HEAD
- `check:all` 606 pass / 0 fail with PG env set
