---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 07
subsystem: http
tags: [idempotency, numbers, rate-limit, inbound, postgres]
requires:
  - phase: 04-05
    provides: runScoped, normalizeScope, grantRuntimeRole, pg harness
  - phase: 04-06
    provides: createHostAreas areas option for numbers area test
provides:
  - table-backed idempotency store for the route layer hook
  - inbound event once-claim
  - number series with in-transaction allocate and immutable issued rows
  - public-route token bucket and trusted-proxy client ip resolver
affects: [04-08, 04-10, 04-11, 04-12]
actuals:
  tokens: 15878
  tasks: 4
  commits: 8
plan_head_before: 871aa2f777e1565ae4be4a268adb81785976e27b
plan_head_after: 385e44bb5571966370f5f7316da6637edbdd3f8c
tech-stack:
  added: []
  patterns:
    - idempotency identity is tenant, store, caller, method path, key
    - numbers.number is the formatted display string; value is the sequence
    - publicLimit runs before readBody on public non-health routes
key-files:
  created:
    - runtime/migrations/core/0090_idempotency_numbers.sql
    - runtime/migrations/postgres/0090_number_immutability.sql
    - runtime/src/idempotency/store.mjs
    - runtime/src/idempotency/inbound.mjs
    - runtime/src/numbers/series.mjs
    - runtime/src/numbers/area.mjs
    - runtime/src/http/public-limit.mjs
    - runtime/docs/idempotency-numbers-limits.md
  modified:
    - runtime/src/http/layer.mjs
    - runtime/src/http/route.mjs
    - runtime/tsconfig.json
key-decisions:
  - "Matched contracts reference field names: number is formatted, value is seq"
  - "Void looks up issued rows by formatted number string"
  - "Added a TypeScript shim for contracts numbers so typecheck stays local"
requirements-completed: [CDM-08, NUM-01, NUM-02, NUM-03, NUM-04, SEC-04]
coverage:
  - id: D1
    description: Idempotent POST through real socket replays stored response on both engines
    requirement: CDM-08
    verification:
      - kind: integration
        ref: test/idempotency/tracer.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Number series allocate in caller transaction, gapless, immutable, plugin area
    requirement: NUM-01
    verification:
      - kind: integration
        ref: test/numbers/series.test.mjs
        status: pass
      - kind: integration
        ref: test/numbers/concurrency.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Public routes limited before body read; client ip from socket or trusted proxy
    requirement: SEC-04
    verification:
      - kind: integration
        ref: test/http/public-limit-layer.test.mjs
        status: pass
      - kind: unit
        ref: test/http/client-ip.test.mjs
        status: pass
    human_judgment: false
duration: 35min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 07: Idempotency, numbers and public limits Summary

**Table-backed idempotency with inbound once-claims, gapless in-transaction number series, and a public-route token bucket with trusted-proxy client addresses.**

## Performance

- **Duration:** ~35 min
- **Tasks:** 4
- **Commits:** 6 (including style and jobs-tick lock query fix)

## Accomplishments

- Idempotency store behind the existing route-layer hook; concurrent begins leave one winner; stale and expiry reuse work.
- Number series match the contracts reference shapes; rollback consumes nothing; postgres trigger guards immutability.
- Public non-health routes answer 429 before the body is read; `defineRoute` accepts frozen `rateLimit`.

## Task Commits

1. **Task 1** - `ce1232e` feat(idempotency): table store
2. **Task 2** - `8b91838` feat(idempotency): concurrency and inbound
3. **Task 3** - `aad2128` feat(numbers): series and area
4. **Task 4** - `605a18b` feat(http): public limit
5. **Style** - `abf9760` numbers shim format
6. **Fix** - `1231e47` jobs-tick advisory lock query scoped to backend pid
7. **Fix** - `8e7827c` / `385e44b` migrate-pg advisory lock isolation under parallel suites

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Number field names swapped vs contracts**
- **Fix:** `number` is formatted string, `value` is sequence; void matches on formatted
- **Commit:** `aad2128`

**2. [Rule 3 - Blocking] Typecheck pulled contracts numbers source**
- **Fix:** `types/numbers-shim.d.ts` path mapping
- **Commit:** `aad2128`

**3. [Rule 1 - Bug] Flaky advisory lock assertions under parallel PG suites**
- **Fix:** Scope jobs-tick locks to `pg_backend_pid()`; poll migrate-pg until the core key is free
- **Commit:** `1231e47`, `385e44b`

## Gaps documented

- G1 crash window between handler commit and complete
- G2 inbound claim for host/core only until an SDK area exists
- G3 series must be defined before allocate
- G4 plugin allocate is its own transaction

## Self-Check: PASSED

- FOUND: idempotency store/inbound, numbers series/area, public-limit, docs
- FOUND commits through `385e44b`
- `check:all` 632 pass / 0 fail
