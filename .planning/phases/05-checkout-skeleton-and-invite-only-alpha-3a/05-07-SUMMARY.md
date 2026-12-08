---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 07
subsystem: inventory
tags: [inventory, locations, ledger, allocation, expiry, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: inventory tracer holds, commerce boot, checkout route, catalog stock.changed handler
provides:
  - Locations and movements ledger with priority allocation
  - Guarded reserve/release/commit with backorder and replay by attempt
  - Expiry job expire-holds and sweep_expired service
  - stock.changed emit and PostgreSQL race proof
affects: [checkout holds, catalog availability, pending-payment hold length]

actuals:
  tokens: 19628
  tasks: 3
  commits: 4

plan_head_before: aff0025e45b575638313c2a1362f43b45d99515f
plan_head_after: 33da1555e1b6dabdfc7a52b8db645c4f5af49715

tech-stack:
  added: []
  patterns:
    - Pure planHold planner plus guarded batch executor with bounded re-plan
    - Seed main location on first data use (Postgres declare timing)
    - version_is preconditions on settle for idempotent release/expiry

key-files:
  created:
    - plugins/inventory/src/allocate.ts
    - plugins/inventory/src/expiry.ts
    - plugins/inventory/test/allocate.test.ts
    - plugins/inventory/test/expiry.test.ts
    - packages/runtime/test/e2e/inventory-race.e2e.test.mjs
    - docs/plugins/inventory.md
  modified:
    - plugins/inventory/plugin.json
    - plugins/inventory/src/index.ts
    - plugins/inventory/test/inventory.test.ts
    - plugins/orders/src/index.ts
    - plugins/orders/src/checkout.ts
    - docs/plugins/catalog.md
    - docs/start-here.md

key-decisions:
  - "Seed location main on first data use, not activate, because Postgres declare runs after activate"
  - "Checkout passes kind checkout and lets inventory settings drive hold length"
  - "Race e2e cases share one bootCommerce to avoid shared bundle-cache cleanup races"

patterns-established:
  - "Inventory allocate.ts mirrors tax-manual match.ts as a pure planner"
  - "Expiry finds held rows with expires_at lt now through the index, not a scan"

requirements-completed: [COR-11, COR-17, CDM-05, INV-01, INV-02, INV-04]

coverage:
  - id: D1
    description: Priority allocation without split, backorder and unmanaged skip
    requirement: INV-01
    verification:
      - kind: unit
        ref: plugins/inventory/test/allocate.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Movement ledger and setting-driven holds with idempotent release/commit
    requirement: CDM-05
    verification:
      - kind: unit
        ref: plugins/inventory/test/allocate.test.ts
        status: pass
    human_judgment: false
  - id: D3
    description: Expired holds restore stock once; stock.changed emits after changes
    requirement: INV-02
    verification:
      - kind: unit
        ref: plugins/inventory/test/expiry.test.ts
        status: pass
    human_judgment: false
  - id: D4
    description: Twenty concurrent checkouts for five units never oversell on PostgreSQL
    requirement: COR-11
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/inventory-race.e2e.test.mjs
        status: pass
    human_judgment: false

duration: 9min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 07: Inventory Ledger Summary

**Priority allocation, movement ledger, expiring holds and a PostgreSQL race proof that five of twenty concurrent checkouts win.**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-12-06T00:19:49Z
- **Completed:** 2026-12-06T00:28:00Z
- **Tasks:** 3
- **Files modified:** 13

## Accomplishments

- Locations with priority, a movements ledger, and guarded holds that never split a line
- Expiry sweep (`expire-holds` / `sweep_expired`) restores stock once under version guards
- Race e2e on PostgreSQL 18: exactly 5 of 20 checkouts succeed; docs page shipped

## Task Commits

1. **Task 1: Locations, movements ledger and priority allocation** - `e54e83f727b17d68a5151f6ccb9d605b724bf712` (feat)
2. **Task 2: Expiry sweep and stock.changed** - `cb9637e6be4758fddc67b7eb4c0613458113daa8` (feat)
3. **Task 3: PostgreSQL race proof** - `de40801f28a4e1498067ee383e3182c59b90fb7e` (test)
4. **Task 3: Docs page** - `33da1555e1b6dabdfc7a52b8db645c4f5af49715` (docs)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Seed main location on first data use, not activate**
- **Found during:** Task 3 e2e
- **Issue:** Activate runs before Postgres declares plugin tables; `insert_if_absent` refused the plugin with "a table does not exist"
- **Fix:** Empty activate; `ensureMainLocation` on first handler use (same pattern as tax-manual)
- **Files modified:** `plugins/inventory/src/index.ts`
- **Commit:** `de40801f28a4e1498067ee383e3182c59b90fb7e`

**2. [Rule 2 - Critical] Checkout used a fixed hold_seconds override**
- **Found during:** Task 3 expiry case
- **Issue:** Settings could not shorten checkout holds while orders always passed `hold_seconds: 900`
- **Fix:** Pass `kind: 'checkout'` and let inventory settings drive length
- **Files modified:** `plugins/orders/src/index.ts`, `plugins/orders/src/checkout.ts`
- **Commit:** `de40801f28a4e1498067ee383e3182c59b90fb7e`

**3. [Rule 1 - Bug] Unmanaged-only reserve returned state none**
- **Found during:** Task 1
- **Issue:** Empty picks summarized as `none`; tracer expected `held`
- **Fix:** Return held with empty lines and the computed expires_at
- **Files modified:** `plugins/inventory/src/allocate.ts`
- **Commit:** `e54e83f727b17d68a5151f6ccb9d605b724bf712`

## TDD Gate Compliance

- Task 1 and Task 2 used failing tests first (allocate/expiry), then implementation
- Plan type is `execute` (not plan-level `type: tdd`); RED evidence under `.gsd/tdd-evidence/05-07/`

## Threat Flags

None beyond the plan register (T-5-19, T-5-20, T-5-21 mitigated as planned).

## Known Stubs

None.

## Self-Check: PASSED

- Created files present: allocate.ts, expiry.ts, allocate.test.ts, expiry.test.ts, inventory-race.e2e.test.mjs, docs/plugins/inventory.md
- Commits ancestral to HEAD: e54e83f, cb9637e, de40801, 33da155
- Verify: inventory unit/typecheck/lint green; `npm run test:e2e` green including inventory race; plan-ids and brand check green
- Monorepo pushed: `active-dev` → `origin/active-dev` at `33da1555e1b6dabdfc7a52b8db645c4f5af49715`
