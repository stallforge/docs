---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 08
subsystem: cutover
tags: [cutover, postgres, gated-store, outbox, kernel-assembly, recovery]
requires:
  - phase: 04-04
    provides: write gate, app swap, activation routes
  - phase: 04-06
    provides: outbox, relay, queue, locks, shared cache, job ticks
  - phase: 04-07
    provides: idempotency, inbound, numbers, public limiter, client ip
provides:
  - createCutover with verified copy, CAS flip, dry-run and recovery
  - gated store refusing writes during cutover hold
  - createAnchorStore / retired SQLite statement guard
  - kernel services, background and cutover wired into assemble
  - real-kernel cutover to commerce on PostgreSQL without restart
affects: [04-09, 04-10, 04-11, 04-12]
actuals:
  tokens: 41328
  tasks: 4
  commits: 6
plan_head_before: 385e44bb5571966370f5f7316da6637edbdd3f8c
plan_head_after: f3b39ebd5e55a2dcf64963e77eac7c7adad68379
tech-stack:
  added: []
  patterns:
    - cutover hold refuses at gated store; swap/maintenance stay route-level
    - digest verify compares copy digests only (not racing source counts)
    - host outbox armed after commerce cutover; SQLite keeps sync fan-out
    - openTarget prefers dedicated runtime_url user over test_connection role
key-files:
  created:
    - runtime/migrations/core/0100_cutover.sql
    - runtime/src/cutover/checksum.mjs
    - runtime/src/cutover/copy.mjs
    - runtime/src/cutover/engine.mjs
    - runtime/src/cutover/errors.mjs
    - runtime/src/cutover/marker.mjs
    - runtime/src/cutover/recovery.mjs
    - runtime/src/cutover/target.mjs
    - runtime/src/gate/gated-store.mjs
    - runtime/src/kernel/services.mjs
    - runtime/src/kernel/background.mjs
    - runtime/src/store/boot-connection.mjs
    - runtime/src/store/retired-store.mjs
    - runtime/docs/cutover.md
    - runtime/tools/check-writers.mjs
  modified:
    - runtime/src/kernel/assemble.mjs
    - runtime/src/kernel/loader-adapter.mjs
    - runtime/src/host/events.mjs
    - runtime/src/host/index.mjs
    - runtime/src/gate/gate.mjs
    - runtime/src/setup/stage.mjs
    - runtime/tools/scope-tables.json
key-decisions:
  - "Store-level refusal covers cutover hold only; swap and maintenance stay route-level"
  - "Host events stay sync on SQLite; setOutbox arms the outbox after commerce cutover"
  - "Runtime role for grants comes from runtime_url when it differs from owner_url"
requirements-completed: [SYS-07]
coverage:
  - id: D1
    description: Cutover copies, verifies digests and flips boot record to postgres
    requirement: SYS-07
    verification:
      - kind: integration
        ref: test/cutover/tracer.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Nine-point crash matrix and recovery leave one writable database
    requirement: SYS-07
    verification:
      - kind: integration
        ref: test/cutover/crash.test.mjs
        status: pass
      - kind: integration
        ref: test/cutover/recovery.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Gated store refuses writes during cutover; retired SQLite blocks core writes
    requirement: SYS-07
    verification:
      - kind: unit
        ref: test/gate/gated-store.test.mjs
        status: pass
      - kind: unit
        ref: test/store/retired-store.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Kernel assembly cutover reaches commerce on postgres without restart
    requirement: SYS-07
    verification:
      - kind: integration
        ref: test/kernel/cutover-kernel.test.mjs
        status: pass
    human_judgment: false
duration: 11min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 08: Cutover and kernel assembly Summary

SQLite system store cutover to PostgreSQL with digest verify, CAS flip, crash recovery and full kernel wiring to commerce without restart.

## Performance

- **Duration:** ~11 min wall for Task 4 finish after resume (full plan spanned prior sessions)
- **Tasks:** 4
- **Files modified:** 45 across the plan commits

## Accomplishments

- Cutover engine copies scoped and unscoped tables, verifies digests, resets sequences and flips the boot record once.
- Crash matrix and recovery leave exactly one authoritative database; outcomes file stays hash-pinned.
- Gated store refuses writes for the cutover hold; retired SQLite allows only boot tables.
- Kernel assemble wires services, background, idempotency/rate-limit layer options and real-plugin cutover to commerce.

## Task Commits

1. **Task 1: Copy, verify and flip** - `01a0114` (feat)
2. **Task 2: Failures, dry-run, refusals, gated store, commerce stage** - `2b9233a` (feat)
3. **Task 3: Crash matrix and recovery** - `daf6016` / `a76e4ef` / `89d2eaf` (test/feat)
4. **Task 4: Assembly wiring** - `f3b39eb` (feat)

## Ten wiring steps (Task 4)

1. services.mjs — outbox, relay, ticks, queue, locks, cache, idempotency, inbound, numbers, limiter, client ip, scope resolver
2. assemble store — anchor + gated active store
3. assemble data — active backend; loader gets backend, hostOptions, scope
4. assemble layer — idempotency, publicLimit, clientIp, requestScope
5. assemble background — start after loader.start; stop hook after plugins
6. commerce boot — setScope (and setOutbox) when stage is commerce
7. cutover/target.mjs — makeOpenTarget over database plugin callFor
8. assemble cutover — createCutover activate retargets store/backend and swaps to commerce
9. frozen kernel exposes anchor, cutover, background, services, backendControl; sqliteStore aliases anchor
10. docs/cutover.md + check:all green

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Anchor transactions dropped afterCommit**
- **Found during:** Task 4
- **Issue:** createAnchorStore wrapTx omitted afterCommit, breaking stage/auth commits
- **Fix:** Forward afterCommit on wrapped handles
- **Files modified:** src/store/retired-store.mjs
- **Commit:** f3b39eb

**2. [Rule 1 - Bug] test_connection runtime_role was the owner user**
- **Found during:** Task 4
- **Issue:** Grants went to postgres while openRuntimeStore used rt_* credentials
- **Fix:** Prefer runtime_url username when it differs from owner_url
- **Files modified:** src/cutover/target.mjs
- **Commit:** f3b39eb

**3. [Rule 2 - Missing] Host outbox broke sync event tests**
- **Found during:** Task 4
- **Issue:** Passing outbox into createHostAreas queued every emit on SQLite
- **Fix:** Keep sync fan-out until commerce; host.setOutbox after cutover activate
- **Files modified:** src/kernel/loader-adapter.mjs, src/host/events.mjs, src/host/index.mjs, src/kernel/assemble.mjs
- **Commit:** f3b39eb

**4. [Rule 3 - Blocking] Biome reformatted the crash outcomes table**
- **Found during:** Task 4 check:all
- **Issue:** Format changed the pinned hash
- **Fix:** Accept biome table formatting and update EXPECTED hash
- **Files modified:** test/cutover/expected-outcomes.md, test/cutover/expected-outcomes.hash.test.mjs
- **Commit:** f3b39eb

**5. [Rule 2 - Missing] Gated store omitted generation**
- **Found during:** Task 4 check:all
- **Issue:** database tracer expected kernel.store.generation through the gated wrapper
- **Fix:** Forward generation getter
- **Files modified:** src/gate/gated-store.mjs
- **Commit:** f3b39eb

## Self-Check: PASSED

- FOUND: docs/cutover.md, src/cutover/target.mjs, src/kernel/services.mjs, src/kernel/background.mjs, 04-08-SUMMARY.md
- FOUND commits: 01a0114, 2b9233a, 89d2eaf, f3b39eb (ancestors of HEAD)
- check:all: 688 pass
