---
phase: 06-remaining-core-plugins-3b
plan: 13
subsystem: plugins
tags: [tax, cart, inventory, events, customer-groups, outbox]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: cart services, customer-accounts groups, inventory allocate announce
provides:
  - Tax slot 0.4.0 optional customer context on calculate
  - cart.set_customer_groups and customer-accounts group sync
  - cart.updated event and get_cart_contact service
  - stock.low event with per-variant thresholds
affects: [tax providers, abandoned-cart plugins, inventory operators]

actuals:
  tokens: 22056
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - Push full group id lists to cart to avoid dependency cycles
    - Guarded is_low flip for single-winner stock.low under concurrency
    - Event payloads hold ids and flags only; contact service returns email

key-files:
  created:
    - stallforge-monorepo/packages/contracts/rfc/0020-cart-updated-and-low-stock-events.md
    - stallforge-monorepo/packages/contracts/rfc/0021-tax-customer-context.md
    - stallforge-monorepo/plugins/cart/src/tax-context.ts
    - stallforge-monorepo/plugins/cart/src/events.ts
    - stallforge-monorepo/plugins/customer-accounts/src/group-sync.ts
    - stallforge-monorepo/plugins/inventory/src/lowstock.ts
  modified:
    - stallforge-monorepo/packages/contracts/slot-shapes/tax.json
    - stallforge-monorepo/packages/contracts/event-catalog.json
    - stallforge-monorepo/plugins/cart/src/index.ts
    - stallforge-monorepo/plugins/customer-accounts/src/groups.ts
    - stallforge-monorepo/plugins/inventory/src/allocate.ts

key-decisions:
  - "Patch bumps (cart 0.2.1, customer-accounts 0.1.1, inventory 0.1.2) keep caret ranges valid"
  - "Group ids reach the cart by push, not pull, to avoid a loader cycle"
  - "RFCs 0020 and 0021 accepted dated 2026-12-07"

patterns-established:
  - "Mirror tables owned by the caller when the owning plugin already depends on the caller"
  - "Sync full lists (not deltas) so retries repair interrupted pushes"

requirements-completed: [COR-23, TAX-04, INV-05]

coverage:
  - id: D1
    description: Tax calculate receives optional customer and group ids from cart
    requirement: TAX-04
    verification:
      - kind: unit
        ref: plugins/cart/test/tax-customer.test.ts#guest and customer cart tax inputs
        status: pass
    human_judgment: false
  - id: D2
    description: Membership changes and erasure keep cart group lists current
    requirement: TAX-04
    verification:
      - kind: unit
        ref: plugins/customer-accounts/test/group-sync.test.ts
        status: pass
    human_judgment: false
  - id: D3
    description: cart.updated emits ids only; get_cart_contact returns email
    requirement: COR-23
    verification:
      - kind: unit
        ref: plugins/cart/test/events.test.ts
        status: pass
    human_judgment: false
  - id: D4
    description: stock.low fires once per downward crossing including concurrency
    requirement: INV-05
    verification:
      - kind: unit
        ref: plugins/inventory/test/lowstock.test.ts#concurrent holds
        status: pass
    human_judgment: false

plan_head_before: a9acc77ad71c83258585251a55d735b2c1cea88d
plan_head_after: b8583efcadcb8fa84a66ff4c9c8a6c7873db77aa
commits: 8

duration: 67min
completed: 2026-12-08
status: complete
---

# Phase 06 Plan 13: Tax customer context, cart.updated, and stock.low Summary

**Tax slot 0.4.0 optional customer context, cart group sync, cart.updated with contact service, and inventory stock.low with concurrent-crossing guard.**

## Performance

- **Duration:** 67 min
- **Started:** 2026-12-08T01:10:58Z
- **Completed:** 2026-12-08T02:18:20Z
- **Tasks:** 3
- **Files modified:** 36

## Accomplishments

- Tax slot at 0.4.0 with optional `customer` on `calculate`; cart sends group ids only for customer carts
- customer-accounts pushes full membership lists to `cart.set_customer_groups` on add, remove, delete, and erasure
- `cart.updated` and `stock.low` catalogued behind accepted RFCs; contact service and threshold routes ship with tests

## Task Commits

Each task was committed atomically (measured window also includes 3 interleaved inventory allocation commits from a parallel plan):

1. **Task 1: Tax slot receives the customer and group ids** - `406d5c3` (feat)
2. **Task 2: Keep the cart's group list equal to memberships** - `27b6525` (feat)
3. **Task 3: cart.updated with contact service, and stock.low** - `3bc052a` (feat)
4. **Task 3 follow-up: type cart.updated payloads in tests** - `94d18e6` (fix)
5. **Task 3 follow-up: expect tax contract version 0.4.0 in shapes suite** - `b8583ef` (fix)

## Files Created/Modified

- `packages/contracts/rfc/0021-tax-customer-context.md` - Accepted tax 0.4.0 RFC
- `packages/contracts/rfc/0020-cart-updated-and-low-stock-events.md` - Accepted event catalog RFC
- `plugins/cart/src/tax-context.ts` - Group links table helpers and validation
- `plugins/cart/src/events.ts` - `announceCart` for `cart.updated`
- `plugins/customer-accounts/src/group-sync.ts` - Push memberships to cart
- `plugins/inventory/src/lowstock.ts` - Threshold evaluation and total sum
- Docs under `docs/slots/tax.md`, `docs/plugins/cart.md`, `customer-accounts.md`, `inventory.md`, `tax-manual.md`

## Decisions Made

- Owner second-round decisions accepted as written (push model, ids only, patch bumps, capability re-approval, threshold table)
- RFCs 0020 and 0021 Status accepted dated 2026-12-07

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Typed cart.updated payloads in events tests**
- **Found during:** Task 3 verification (`npm run typecheck`)
- **Issue:** `host.emitted()` payload typed as `unknown`, failing cart package typecheck
- **Fix:** Narrowed test helper to `CartUpdatedPayload`
- **Files modified:** `plugins/cart/test/events.test.ts`
- **Commit:** `94d18e6`

**2. [Rule 3 - Blocking] Erasure failure assertion uses callHandler**
- **Found during:** Task 2
- **Issue:** `emitExternal` did not surface handler rejection for a throwing cart stub
- **Fix:** Assert failure through `host.callHandler('onErasureRequested', ...)`
- **Files modified:** `plugins/customer-accounts/test/group-sync.test.ts`
- **Commit:** `27b6525`

**3. [Rule 1 - Bug] Slot-shapes suite still pinned tax at 0.3.0**
- **Found during:** `npm run ci:local` act:unit
- **Issue:** `slot-shapes-all.test.mjs` expected tax `contract_version` 0.3.0 after RFC 0021 bumped it to 0.4.0
- **Fix:** Update the version map entry for tax to `0.4.0`
- **Files modified:** `packages/contracts/test/slot-shapes-all.test.mjs`
- **Commit:** `b8583ef`

---

**Total deviations:** 3 auto-fixed (Rule 1 ×2, Rule 3 ×1)
**Impact on plan:** Necessary for typecheck and CI correctness; no scope creep.

## Issues Encountered

- Parallel inventory allocation commits landed on `active-dev` during this plan (`bc0bdb4`, `a9715ea`, `6874d96`); lowstock announce wiring and tests were re-verified afterward and stayed green. Inventory package version is now `0.1.3` after that parallel plan.

## User Setup Required

None - no external service configuration required. Operators who upgrade cart must re-approve the capability list that now includes `events:emit`.

## Next Phase Readiness

Contract hooks for tax exemptions, abandoned-cart plugins, and low-stock alerts are in place. Remaining incomplete plan in this phase is 06-14.

## Self-Check: PASSED

- FOUND: packages/contracts/rfc/0020-cart-updated-and-low-stock-events.md
- FOUND: packages/contracts/rfc/0021-tax-customer-context.md
- FOUND: plugins/cart/src/tax-context.ts
- FOUND: plugins/cart/src/events.ts
- FOUND: plugins/customer-accounts/src/group-sync.ts
- FOUND: plugins/inventory/src/lowstock.ts
- FOUND: 406d5c3, 27b6525, 3bc052a, 94d18e6, b8583ef ancestors of HEAD
- NOTE: measured `commits: 8` includes 3 interleaved inventory-allocation commits from a parallel plan on `active-dev`

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-08*
