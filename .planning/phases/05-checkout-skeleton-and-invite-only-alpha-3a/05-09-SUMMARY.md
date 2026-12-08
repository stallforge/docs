---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 09
subsystem: shipping
tags: [shipping, zones, free-over, pickup, cart-subtotal, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: shipping-manual stub, cart snapshot and checkout path, tax-manual docs pattern
provides:
  - Manual shipping zones with flat, free-over and pickup options
  - Pure zone matcher and option pricer
  - Cart subtotal service for server-side free-over thresholds
  - PostgreSQL proof through checkout and shipping plugin docs
affects: [checkout shipping selection, tax shipping amount, storefront rates]

actuals:
  tokens: 37380
  tasks: 3
  commits: 4

plan_head_before: 33da1555e1b6dabdfc7a52b8db645c4f5af49715
plan_head_after: dc0c3509a24dde814d2b4b6eaa359ffc4e02b70e

tech-stack:
  added: []
  patterns:
    - Pure zones.ts matcher (region specificity, free-over pricing) like tax-manual match.ts
    - Cart subtotal service from priced lines only to avoid fulfillment call cycles
    - seedManualShipping helper for e2e zone-then-option seeding

key-files:
  created:
    - plugins/shipping-manual/src/zones.ts
    - plugins/shipping-manual/test/zones.test.ts
    - packages/runtime/test/e2e/shipping.e2e.test.mjs
    - docs/plugins/shipping-manual.md
  modified:
    - plugins/shipping-manual/plugin.json
    - plugins/shipping-manual/src/index.ts
    - plugins/shipping-manual/test/shipping-manual.test.ts
    - plugins/cart/plugin.json
    - plugins/cart/src/index.ts
    - plugins/cart/test/cart.test.ts
    - packages/runtime/test/setup/commerce.mjs
    - docs/start-here.md

key-decisions:
  - "Free-over reads cart.subtotal with order_id as cart id; missing cart skips the threshold"
  - "Pickup location and option tax_class stay in the shipping plugin; tax uses its own shipping_tax_class setting"
  - "SDK has no plugin logger yet; missing-cart path continues without an info log"

patterns-established:
  - "Zone specificity: region list beats country-only, then lowest id"
  - "Snapshot and putShipping both match option ids against a fresh listRates result"

requirements-completed: [COR-06, SHP-01, SHP-02]

coverage:
  - id: D1
    description: Zone matching and three option types with pure matcher
    requirement: SHP-01
    verification:
      - kind: unit
        ref: plugins/shipping-manual/test/zones.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Server-side free-over threshold from cart subtotal
    requirement: SHP-02
    verification:
      - kind: unit
        ref: plugins/shipping-manual/test/shipping-manual.test.ts#free_over drops to zero when the cart subtotal crosses the threshold with no client input
        status: pass
    human_judgment: false
  - id: D3
    description: Stale option refused at snapshot; bad destination option is bad_input
    requirement: COR-06
    verification:
      - kind: unit
        ref: plugins/cart/test/cart.test.ts#selecting a shipping option outside the destination is bad_input; a stale option is not_found at snapshot
        status: pass
    human_judgment: false
  - id: D4
    description: Zones, threshold, pickup and unmatched destination through PostgreSQL checkout
    requirement: SHP-01
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/shipping.e2e.test.mjs
        status: pass
    human_judgment: false

duration: 7min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 09: Manual Shipping Zones Summary

Manual shipping now prices from zones with flat, free-over and pickup options; free-over uses the cart's server-side subtotal service.

## Performance

- **Duration:** 7 min
- **Tasks:** 3/3
- **Commits:** 4

## Accomplishments

- Replaced country lists on options with zones, admin CRUD, and a pure matcher
- Added cart `subtotal` and wired shipping thresholds without a fulfillment call cycle
- Proved flat, free-over, pickup and unmatched destinations on PostgreSQL 18
- Documented the plugin and linked it from start-here

## Task Commits

| Task | Commit | Title |
|------|--------|-------|
| 1 | `4ae0617` | feat(shipping-manual): add zones and flat, free-over and pickup options |
| 2 | `fae1a80` | feat(cart): add a subtotal service for shipping thresholds |
| 3a | `ee9070c` | test(runtime): prove shipping zones through checkout |
| 3b | `dc0c350` | docs: add the shipping plugin page |

## TDD Gate Compliance

- **RED:** Stubbed `zones.ts` so pure matcher assertions failed (e.g. region-specific zone expected `z-a`, got `null`). Evidence at `.gsd/tdd-evidence/05-09/red-zones.json` (`gsd_run` classifier unavailable in this environment; semantic assessment recorded).
- **GREEN:** Full matcher, plugin routes/tables and cart subtotal wiring made the suites pass.
- **REFACTOR:** None beyond Biome format.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Callers still seeded options with `countries`**
- **Found during:** Task 3 e2e verify
- **Issue:** Checkout, tax, pricing, seam, inventory-race and orders tests used the old options shape
- **Fix:** Added `seedManualShipping` and updated those call sites
- **Files modified:** `packages/runtime/test/setup/commerce.mjs`, e2e files, `plugins/orders/test/checkout.test.ts`
- **Commit:** `ee9070c`

**2. [Rule 2 - Correctness] Snapshot destination omitted region**
- **Found during:** Task 2
- **Issue:** `listRates` from cart snapshot passed country only
- **Fix:** Pass country and region through `listShippingRates`
- **Files modified:** `plugins/cart/src/index.ts`
- **Commit:** `fae1a80`

### Deferred / intentional

- **SDK logger missing:** Plan asked for an info log when cart subtotal is `not_found`. PluginContext has no logger; the path continues with no threshold and no log. Recorded as a key decision.

## Threat Flags

None beyond the plan register (stale option and free-over bypass are mitigated and tested).

## Known Stubs

None.

## Self-Check: PASSED

- `plugins/shipping-manual/src/zones.ts` FOUND
- `docs/plugins/shipping-manual.md` FOUND
- `packages/runtime/test/e2e/shipping.e2e.test.mjs` FOUND
- Commits `4ae0617`, `fae1a80`, `ee9070c`, `dc0c350` are ancestors of HEAD
