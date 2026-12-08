---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 24
subsystem: pricing-inventory
tags: [pricing, inventory, plugin, adjust, stock-hold, money]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: catalog plugin layout, plugin-sdk money subpath, testkit adapter
provides:
  - Pricing core plugin with prices table, PUT /prices, and price_lines service
  - Inventory core plugin with levels and reservations, guarded reserve/release/commit
  - Plugin scan allows the money subpath and #sdk/money alias
affects:
  - cart snapshot and line pricing
  - checkout stock holds
  - later price table and location allocation plans

actuals:
  tokens: 8386
  tasks: 1
  commits: 3

plan_head_before: 934f2e3a00790c6b8935488f7fe4555e0ce30b03
plan_head_after: 1a55b99509cc12960bfa9a681a921ceef4e6347f

tech-stack:
  added: []
  patterns:
    - Core plugins import SDK money helpers through #sdk/money (brand-safe package alias)
    - Stock changes use one guarded data.adjust inside data.batch; never read-then-write available

key-files:
  created:
    - plugins/pricing/plugin.json
    - plugins/pricing/src/index.ts
    - plugins/pricing/test/pricing.test.ts
    - plugins/inventory/plugin.json
    - plugins/inventory/src/index.ts
    - plugins/inventory/test/inventory.test.ts
  modified:
    - packages/plugin-sdk/src/scan.mjs
    - packages/plugin-sdk/test/scan.test.mjs
    - package-lock.json

key-decisions:
  - "PUT /levels without available returns the current row so tests can read stock without a GET route"
  - "Empty managed-line sets skip data.batch (schema requires at least one operation)"

patterns-established:
  - "price_lines returns { lines: [{ variant_id, quantity, unit_price }] } digit strings from the price table"
  - "reserve sorts variant ids, adjusts with require available gte quantity, maps precondition_failed to conflict"

requirements-completed: []

coverage:
  - id: D1
    description: Price lookup returns unit prices from the price table; missing currency fails not_found naming the variant; JSON number amounts are refused
    verification:
      - kind: unit
        ref: npm test -w @stallforge/pricing
        status: pass
    human_judgment: false
  - id: D2
    description: Guarded stock hold — short line leaves available unchanged; release restores; commit does not touch available; racing last-unit holds leave one winner
    verification:
      - kind: unit
        ref: npm test -w @stallforge/inventory
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-05
status: complete
---

# Phase 05 Plan 24: Pricing and Inventory Summary

Price lookup and guarded stock holds ship as required core plugins on the testkit adapter, with unit prices never taken from the client and short or racing holds leaving stock consistent.

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-05T22:48:14Z
- **Completed:** 2026-12-05T22:51:37Z
- **Tasks:** 1/1
- **Files:** 15 changed

## Accomplishments

- Added `@stallforge/pricing` with `prices` table, `pricing:write` PUT route, and `price_lines` service using `parseMinor`
- Added `@stallforge/inventory` with `levels` / `reservations`, guarded `reserve` in sorted variant order, plus `release` and `commit`
- Allowed the SDK money subpath (and `#sdk/money`) in the plugin import scan so money helpers are usable from plugins

## Task Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| — | Allow money subpath imports in the scan | `baa6f92` | scan.mjs, scan.test.mjs |
| 1a | Pricing plugin | `3835fdf` | plugins/pricing/*, package-lock.json |
| 1b | Inventory plugin with guarded holds | `1a55b99` | plugins/inventory/*, package-lock.json |

## Files Created/Modified

- `plugins/pricing/*` — price table, PUT `/prices`, `priceLines`
- `plugins/inventory/*` — levels/reservations, PUT `/levels`, `reserve` / `release` / `commit`
- `packages/plugin-sdk/src/scan.mjs` — allow money subpath and `#sdk/money`
- `package-lock.json` — workspace entries for the two plugins

## Decisions Made

- Read path for stock: `PUT /levels` with `variant_id` + `location_id` and no `available` returns the current row (no GET in this minimal slice)
- Unmanaged-only reserves return `held` with empty lines and skip `data.batch` (empty operations are schema-invalid)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Plugin scan blocked money helpers**
- **Found during:** Task 1 (pricing)
- **Issue:** `import { parseMinor } from '#sdk/money'` was refused as `runtime-internal`; `@stallforge/plugin-sdk/money` was refused as `bare-specifier`, so plugins could not use the documented money subpath.
- **Fix:** Allow `SDK_PACKAGE/money` and `#sdk` / `#sdk/money` in the scan; extend scan table tests.
- **Files modified:** `packages/plugin-sdk/src/scan.mjs`, `packages/plugin-sdk/test/scan.test.mjs`
- **Commit:** `baa6f92`

**2. [Rule 1 - Bug] Empty batch refused for unmanaged-only reserve**
- **Found during:** Task 1 (inventory)
- **Issue:** Skipping every line when `manage_inventory` is false produced `operations: []`, which the data API schema rejects.
- **Fix:** Skip `data.batch` when there are no managed targets; still return `state: held` with empty lines.
- **Files modified:** `plugins/inventory/src/index.ts`
- **Commit:** `1a55b99`

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 bug)
**Impact on plan:** Required for pricing to load and for unmanaged variants to reserve cleanly. No scope creep.

## Issues Encountered

None beyond the deviations above.

## TDD Gate Compliance

Plan frontmatter is `type: execute` with one `tdd="true"` task; `TDD_MODE` was false so the MVP+TDD runtime gate did not apply. Tests were written first for pricing (RED: pass 0 / fail 3 on stub handlers), then implemented; inventory followed the same behavior-first tests on the testkit.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Pricing and inventory services are callable for cart snapshot, line pricing, and checkout holds. Later plans extend price resolution rules and multi-location allocation.

## Self-Check: PASSED

- FOUND: `plugins/pricing/plugin.json`, `plugins/pricing/src/index.ts`, `plugins/pricing/test/pricing.test.ts`
- FOUND: `plugins/inventory/plugin.json`, `plugins/inventory/src/index.ts`, `plugins/inventory/test/inventory.test.ts`
- FOUND commits: `baa6f92`, `3835fdf`, `1a55b99` (ancestors of HEAD)
- Verify: pricing and inventory unit tests, typecheck, lint, route-policy, import-boundary, plan-ids, brand — all exit 0

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Completed: 2026-12-05*
