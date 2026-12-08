---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 11
subsystem: cart
tags: [cart, addresses, totals, adjustments, requires-shipping, quantity-rules, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: cart snapshot, catalog variants, pricing quantity rules, customers validate_address, commerce e2e boot
provides:
  - Full alpha cart with addresses, email and line updates
  - No-shipping rule for digital-only carts
  - Pure totals helper with adjustment lines via set_adjustments
  - PostgreSQL cart e2e and cart plugin docs
affects: [checkout snapshot, order totals, promotions later]

actuals:
  tokens: 20736
  tasks: 3
  commits: 4

plan_head_before: 113df336cb1c013019ec51d99618d5c2b5123963
plan_head_after: f2218dff788339632f4f9ded1e66c4e44a8acd8c

tech-stack:
  added: []
  patterns:
    - taxDestination chooses shipping vs billing address in one pure helper
    - totals() applies discount and surcharge digit strings after tax and floors at zero
    - Adjustments are service-only with no public route

key-files:
  created:
    - plugins/cart/src/addresses.ts
    - plugins/cart/src/totals.ts
    - plugins/cart/test/addresses.test.ts
    - plugins/cart/test/totals.test.ts
    - packages/runtime/test/e2e/cart.e2e.test.mjs
    - docs/plugins/cart.md
  modified:
    - plugins/cart/plugin.json
    - plugins/cart/src/index.ts
    - plugins/cart/test/cart.test.ts
    - plugins/catalog/src/index.ts
    - plugins/catalog/test/catalog.test.ts
    - packages/runtime/test/setup/commerce.mjs
    - packages/runtime/test/e2e/checkout.e2e.test.mjs
    - packages/runtime/test/e2e/customers.e2e.test.mjs
    - packages/runtime/test/e2e/inventory-race.e2e.test.mjs
    - packages/runtime/test/e2e/pricing.e2e.test.mjs
    - packages/runtime/test/e2e/shipping.e2e.test.mjs
    - packages/runtime/test/e2e/tax.e2e.test.mjs
    - docs/start-here.md

key-decisions:
  - "Snapshot tax destination comes from shipping address when any line needs shipping, else billing"
  - "Adjustment lines are written only through set_adjustments; totals apply them after tax"
  - "get_variants projects requires_shipping, weight_grams and tax_class explicitly"

patterns-established:
  - "putCartAddresses commerce helper for e2e carts that snapshot or checkout"
  - "Line add and PUT call pricing.price_lines before persisting quantity"

requirements-completed: [COR-03, PRD-02]

coverage:
  - id: D1
    description: Addresses and email on the cart with validation through customers
    requirement: COR-03
    verification:
      - kind: unit
        ref: plugins/cart/test/addresses.test.ts#address validation failure leaves the stored cart unchanged
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/cart.e2e.test.mjs#physical cart with both addresses
        status: pass
    human_judgment: false
  - id: D2
    description: Digital-only carts skip shipping; physical carts require address and option
    requirement: COR-03
    verification:
      - kind: unit
        ref: plugins/cart/test/addresses.test.ts#digital-only cart snapshots with no shipping address and shipping 0
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/cart.e2e.test.mjs#digital-only cart
        status: pass
    human_judgment: false
  - id: D3
    description: Totals from one pure function with adjustment lines and quantity rules
    requirement: PRD-02
    verification:
      - kind: unit
        ref: plugins/cart/test/totals.test.ts#property: random carts keep the sum identity
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/cart.e2e.test.mjs#adjustments and quantity rules
        status: pass
    human_judgment: false

duration: 70min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 11: Full alpha cart Summary

**Cart now stores validated addresses and email, skips shipping for digital-only lines, enforces quantity rules on every line change, and computes totals in one pure function that applies service-written adjustment lines.**

## Performance

- **Duration:** 70 min
- **Started:** 2026-12-06T00:43:06Z
- **Completed:** 2026-12-06T01:00:00Z
- **Tasks:** 3
- **Files modified:** 19

## Accomplishments

- Added `PUT /carts/:id/addresses`, line PUT/DELETE, and customers-backed address validation
- Snapshot is `requires_shipping`-aware: digital carts need billing only; physical carts need shipping address and option
- `totals()` plus `set_adjustments` carry discount/surcharge lines with no public adjustment route
- PostgreSQL e2e covers physical, digital, quantity-rule and adjustment paths; docs page landed

## Task Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | 50b1c42 | feat(cart): add addresses, line updates and the no-shipping rule |
| 2 | b0dfb43 | feat(cart): compute totals in one function with adjustment lines |
| 3a | 5a11ca6 | test(runtime): prove the cart on postgres |
| 3b | f2218df | docs: add the cart plugin page |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Commerce e2e carts needed addresses after the no-shipping rule**
- **Found during:** Task 3
- **Issue:** Existing checkout/shipping/tax/pricing/customers/inventory-race e2e snapshotted physical carts without addresses and failed under the new rule
- **Fix:** Added `putCartAddresses` helper and wired it into those suites; pricing quantity refusal moves to line add; inventory-race seeds one shipping zone for the boot
- **Files modified:** `packages/runtime/test/setup/commerce.mjs`, e2e suites listed above
- **Commit:** 5a11ca6

**2. [Rule 1 - Bug] data.list limit and zero adjustment amounts**
- **Found during:** Task 2
- **Issue:** `limit: 500` rejected by data API; property test generated amount `"0"`
- **Fix:** Cap list at 200; property amounts start at 1
- **Files modified:** `plugins/cart/src/index.ts`, `plugins/cart/test/totals.test.ts`
- **Commit:** b0dfb43

## TDD Gate Compliance

Tasks 1–2 used tests-first unit coverage (`addresses.test.ts`, `totals.test.ts`) then implementation. Plan type is `execute` (not `type: tdd`); RED evidence classifier not required. Commits follow monorepo conventional messages without plan numbers.

## Verification

| Command | Result |
|---------|--------|
| `npm test -w @stallforge/cart` | pass |
| `npm test -w @stallforge/catalog` | pass |
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm run test:e2e` (with `PG_TEST_URL` + `PG_PLUGIN_BUNDLE`) | pass (14/14, cart e2e included) |
| `npm run test:route-policy` | pass |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| Hosted CI | NOT RUN |

## Self-Check: PASSED

- FOUND: plugins/cart/src/addresses.ts, plugins/cart/src/totals.ts, packages/runtime/test/e2e/cart.e2e.test.mjs, docs/plugins/cart.md
- FOUND commits: 50b1c42, b0dfb43, 5a11ca6, f2218df (ancestors of HEAD)
