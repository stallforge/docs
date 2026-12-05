---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 03
subsystem: runtime-database
tags: [provider-store, active-store, migrations, pg-xact, image-pins, postgres]
requires:
  - phase: 04-01
    provides: database slot shapes, CONN descriptor, database-driver scan profile
  - phase: 04-02
    provides: database-postgres bundle and handlers
provides:
  - createProviderStore over the database slot
  - createActiveStore generation retarget proxy
  - lock strategies (sqlite-row, pg-xact) and postgres migration namespace
  - prepareProviderStore
  - image-plugins.json pin check and pin tool
affects: [04-04, 04-05, 04-09, 04-11]
actuals:
  tokens: 24030
  tasks: 4
  commits: 3
plan_head_before: b97f90a2bbdf0cde635703ce7af41b2318f9d55e
plan_head_after: aec85974e69a3bb299af95414acca2a0ba54de0b
tech-stack:
  added: []
  patterns:
    - provider store adapts slot handlers to the SQLite store interface
    - active store captures the target at call start for in-flight work
    - pg-xact uses transaction advisory locks and per-step set_config timeouts
key-files:
  created:
    - runtime/src/database/provider.mjs
    - runtime/src/database/active.mjs
    - runtime/src/database/prepare.mjs
    - runtime/src/store/lock-strategies.mjs
    - runtime/src/kernel/image-pins.mjs
    - runtime/tools/pin-image-plugins.mjs
    - runtime/test/database/contract.mjs
    - runtime/test/database/contract.test.mjs
    - runtime/test/database/active.test.mjs
    - runtime/test/database/errors.test.mjs
    - runtime/test/database/migrate-pg.test.mjs
    - runtime/test/database/lock-strategies.test.mjs
    - runtime/test/kernel/image-pins.test.mjs
    - runtime/test/tools/pin-tool.test.mjs
  modified:
    - runtime/src/store/migrate.mjs
    - runtime/src/store/errors.mjs
    - runtime/src/store/sqlite-store.mjs
    - runtime/src/store/index.mjs
    - runtime/src/kernel/assemble.mjs
    - runtime/src/kernel/loader-adapter.mjs
    - runtime/src/loader/boot.mjs
    - runtime/src/loader/bundle.mjs
    - runtime/tools/check-boundaries.mjs
    - runtime/docs/container.md
    - runtime/docs/trust-and-containment.md
    - runtime/CHANGELOG.md
    - contracts/biome.json
key-decisions:
  - "Provider decode maps rows/row_count from 04-01 shapes; connection and role ride on query and begin"
  - "Migration lock is chosen by store.kind; postgres namespace is skipped on SQLite"
  - "Image pin check runs for image-sourced official plugins when image-plugins.json is present"
patterns-established:
  - "One shared store contract suite must pass on SQLite and the provider"
  - "Guard mutations prove generation routing, rollback, advisory-lock-before-ledger, and statement timeouts"
requirements-completed: [KRN-12]
coverage:
  - id: D1
    description: Provider store and active proxy retarget by generation
    requirement: KRN-12
    verification:
      - kind: unit
        ref: runtime/test/database/tracer.test.mjs
        status: pass
      - kind: unit
        ref: runtime/test/database/active.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Shared store contract on SQLite and PostgreSQL
    requirement: KRN-12
    verification:
      - kind: integration
        ref: runtime/test/database/contract.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: PostgreSQL transaction-lock migration runner with timeouts and ordering
    requirement: KRN-12
    verification:
      - kind: integration
        ref: runtime/test/database/migrate-pg.test.mjs
        status: pass
      - kind: unit
        ref: runtime/test/migrate.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Image pin check refuses a mismatched official database plugin before import
    requirement: KRN-12
    verification:
      - kind: unit
        ref: runtime/test/kernel/image-pins.test.mjs
        status: pass
      - kind: other
        ref: npm run check:all
        status: pass
    human_judgment: false
duration: 90min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 03: Provider seam, migration locks and image pins Summary

The runtime store is now a retargetable proxy over either SQLite or a provider store built from the database slot; the same migration runner applies portable core files on both engines with transaction advisory locks on PostgreSQL; image-sourced official database plugins are hash-pinned.

## Performance

- **Duration:** ~90 min (resume from mid-Task 1)
- **Tasks:** 4/4
- **Commits from plan ledger:** 3 (Task 1 was already on `active-dev` before resume)

## Accomplishments

- Provider store (`createProviderStore`) maps slot handlers to the SQLite store interface; active store retargets by newer generation only.
- Shared nine-case contract suite green on SQLite and real PostgreSQL 18 (`pg-rt` + optional PgBouncer).
- Lock strategies `sqlite-row` / `pg-xact`; `postgres` namespace skipped on SQLite; race, timeout, checksum and order cases proven on PostgreSQL.
- Image pin reader/check, pin tool, loader wiring, docs and changelog; `check:all` green (480 tests).

## Repositories and commits (all on `active-dev`, signed, DCO)

| Repo | SHA | Message |
| --- | --- | --- |
| runtime | b97f90a | feat(database): add a provider store and a retargetable active store |
| runtime | 71f9705 | test(database): add store contract suite for both engines |
| runtime | 2516e21 | feat(store): add lock strategies and a postgres migration runner |
| runtime | aec8597 | feat(kernel): refuse an image database plugin with a wrong pin |
| contracts | 9f7bcce | chore: ignore local cursor and trail folders in biome |

Pushed: runtime `active-dev` through `aec8597`; contracts biome ignore through `9f7bcce`.

## Assumption mismatches (A1–A6)

- **A1 replaced by 04-01 shapes:** answers are `{ rows, row_count }`; decode maps mode `one`/`all`/`run` accordingly. Connection descriptor and role ride on `query`/`begin`.
- **A5:** bundle exports `handlers`; tests call them directly via `pg-slot.mjs` with scratch databases.
- **A6:** `PG_PLUGIN_BUNDLE`, `PG_TEST_URL`, `PG_TEST_POOLED_URL` were set for this run (PostgreSQL 18 on `127.0.0.1:55432`, PgBouncer on `56432`). Pooled concurrent migration case ran.

## Changes to drafted code

- Provider: connection/role binding; decode uses `rows`/`row_count`; mapSlotError also reads `details.reason`.
- SQLite store: reject non-finite numbers; misuse inside a transaction returns a rejected promise (for `assert.rejects`).
- `prepareProviderStore` requires `connection` and uses `role: 'owner'`.
- Tracer asserts no idle-in-transaction connection after a failed provider transaction.
- Biome shared ignore for `.cursor` / `.trail` (contracts + runtime copy).

## Mutation proofs (not committed)

1. Equal generation accepted → stale-generation test failed.
2. Store selected after a microtask → in-flight call/retarget test failed.
3. Rollback skipped → tracer idle-in-transaction assertion failed.
4. Advisory lock after ledger read → concurrent migration duplicated a table.
5. Timeouts omitted from `pg-xact.acquire` → statement-timeout test failed to reject.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Biome scanned local `.cursor` / `.trail`**
- **Found during:** Task 4 `check:all`
- **Issue:** Untracked local tooling made `biome check` fail; shared config must stay byte-identical with contracts.
- **Fix:** Added `!.cursor` and `!.trail` to contracts `biome.json` and synced runtime.
- **Commit:** contracts `9f7bcce`

## Auth gates

None.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: `runtime/src/database/provider.mjs`, `active.mjs`, `prepare.mjs`, `lock-strategies.mjs`, `image-pins.mjs`, `tools/pin-image-plugins.mjs`
- FOUND commits: `b97f90a`, `71f9705`, `2516e21`, `aec8597` ancestors of HEAD
- `npm run check:all` equivalent checks passed; `npm test` 480 pass
