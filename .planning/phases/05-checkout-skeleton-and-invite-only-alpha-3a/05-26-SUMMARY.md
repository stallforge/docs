---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 26
subsystem: fulfillment-seam
tags: [shipping, fulfillment, seam-probe, postgres, slot-dispatch, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: catalog, pricing, inventory, payment-manual, tax-manual, bootCommerce, host slot/service dispatch
provides:
  - Manual shipping provider plugin (fulfillment slot, flat-rate options by country)
  - Test-only seam-probe fixture that composes slots and services through the real host
  - PostgreSQL e2e proof of price, reserve, tax, rates and payment
affects:
  - checkout skeleton and cart saga
  - later fulfillment providers

actuals:
  tokens: 6914
  tasks: 2
  commits: 2

plan_head_before: 1d385a191e4c09907dda0577e9dcf82990fdc8c9
plan_head_after: f8f8937bbe5bcf336be31b0b51ec87f7ac8b3258

tech-stack:
  added: []
  patterns:
    - Fulfillment plugins claim the multi slot and filter active options in plugin code
    - bootCommerce.extraPlugins builds and installs test-only fixtures into the image folder

key-files:
  created:
    - plugins/shipping-manual/plugin.json
    - plugins/shipping-manual/src/index.ts
    - plugins/shipping-manual/test/shipping-manual.test.ts
    - packages/runtime/test/fixtures/seam-probe/plugin.json
    - packages/runtime/test/fixtures/seam-probe/src/index.mjs
    - packages/runtime/test/e2e/seam.e2e.test.mjs
  modified:
    - packages/runtime/test/setup/commerce.mjs
    - package-lock.json

key-decisions:
  - "Fulfillment suite cases require createShipment, getTracking and cancelShipment, not listRates alone"
  - "Seam-probe is test-only under packages/runtime/test/fixtures with no required flag"

patterns-established:
  - "extraPlugins on bootCommerce installs non-required fixtures alongside core required plugins"
  - "Client-supplied unit_price on the probe is ignored; pricing comes only from the price table"

requirements-completed: []

coverage:
  - id: D1
    description: Manual shipping provider lists flat-rate options by country and passes the fulfillment slot suite
    verification:
      - kind: unit
        ref: npm test -w @stallforge/shipping-manual
        status: pass
    human_judgment: false
  - id: D2
    description: Seam probe on PostgreSQL prices, reserves, quotes tax, lists rates and authorizes payment through real host dispatch
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/seam.e2e.test.mjs#seam probe
        status: pass
    human_judgment: false

duration: 35min
completed: 2026-12-05
status: complete
---

# Phase 05 Plan 26: Manual Shipping and Seam Probe Summary

Manual shipping provider ships as a required fulfillment plugin, and one PostgreSQL seam e2e proves price, reserve, tax, rates and payment through real host dispatch.

## Performance

- **Duration:** ~35 min
- **Started:** 2026-12-05T22:56:24Z
- **Completed:** 2026-12-05T23:01:00Z
- **Tasks:** 2
- **Files modified:** 11

## Accomplishments

- Shipping-manual stores flat-rate options by country, filters active options in plugin code, and passes `runSlotSuite('fulfillment')`
- Seam-probe fixture calls catalog/pricing/inventory services and tax/fulfillment/payment slots through `sdk.plugins.call` / `sdk.slots.call`
- PostgreSQL seam e2e asserts table price (ignores body `unit_price`), stock decrement, zero tax, one rate, payment `authorized`, and over-quantity `conflict` with stock unchanged

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Manual shipping provider** - `09d1436` (feat)
2. **Task 2: Seam probe e2e** - `f8f8937` (test)

## TDD Gate Compliance

Task 1 used RED→GREEN (plan `tdd="true"`; phase `tdd_mode` false so the MVP runtime gate did not fire):

- **RED:** Stub handlers; target test `listRates returns options for the destination country; unmatched returns empty rates` failed (putOption stub returned 500). Classifier `RED_EVIDENCE_OK` (`target_test_failed`). Evidence under `.gsd/tdd-evidence/05-26/` (gitignored).
- **GREEN:** Full handlers + tables; all three shipping-manual tests pass including the fulfillment suite.
- Commits: single feat commit after GREEN (matches plan commit slice; RED evidence recorded, not a separate monorepo test commit).

## Suite gap check (fulfillment)

The fulfillment shape suite includes `ship-track-and-cancel`, `list-rates`, and `unknown-shipment-is-not-found`. That means `createShipment`, `getTracking` and `cancelShipment` are required for the suite to pass — not listRates alone. The plugin implements all four handlers with a `shipments` table.

## Files Created/Modified

- `plugins/shipping-manual/*` - Manual shipping package, options/shipments tables, PUT `/options` (`shipping:write`), fulfillment handlers and suite test
- `packages/runtime/test/fixtures/seam-probe/*` - Test-only probe plugin (`slots:call`, `plugins:call`, POST `/run`)
- `packages/runtime/test/e2e/seam.e2e.test.mjs` - PostgreSQL composition proof
- `packages/runtime/test/setup/commerce.mjs` - `extraPlugins` option
- `package-lock.json` - Workspace link for shipping-manual

## Decisions Made

- Fulfillment suite needs all four handlers (gap check above)
- Seam-probe stays under `test/fixtures` without `required`, so `listCorePlugins` excludes it
- Payment and fulfillment multi-slot calls name `payment-manual` and `shipping-manual` as providers

## Deviations from Plan

None - plan executed as written. `packages/runtime/package.json` was not changed because `test:e2e` already globs `test/e2e/*.e2e.test.mjs`.

## Issues Encountered

None

## User Setup Required

None - no external service configuration required beyond the existing local PostgreSQL 18 test container for e2e.

## Next Phase Readiness

- Slot and service dispatch are proven on PostgreSQL with real providers
- Ready for cart/checkout saga work that composes the same seams

## Self-Check: PASSED

- FOUND: `plugins/shipping-manual/plugin.json`
- FOUND: `packages/runtime/test/e2e/seam.e2e.test.mjs`
- FOUND: `packages/runtime/test/fixtures/seam-probe/src/index.mjs`
- FOUND commits: `09d1436`, `f8f8937` ancestors of HEAD

## Threat Flags

None beyond the plan threat model (T-5-10 price table only; T-5-73 `shipping:write` on PUT `/options`).

## Verification

| Command | Result |
|---------|--------|
| `npm test -w @stallforge/shipping-manual` | pass (3) |
| `npm run typecheck -w @stallforge/shipping-manual` | pass |
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` | pass (all workspaces; fail 0) |
| `npm run test:e2e` | pass (6, including seam; PostgreSQL 18) |
| `npm run test:import-boundary` | pass |
| `npm run test:route-policy` | pass |
| `npm run test:conformance-pg` | pass (47) |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| Hosted CI | NOT RUN |

Monorepo pushed: `origin/active-dev` at `f8f8937`.

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Completed: 2026-12-05*
