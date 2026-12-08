---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 28
subsystem: orders
tags: [orders, inventory, pending-payment, payment-event, extend-hold, async-authorize]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: order states, payment ledger, applyOrderChange, inventory holds
provides:
  - Inventory extend_hold service with pending hold length
  - Pending checkout branch with unpaid payment state
  - Idempotent payment_event host service
affects: [fulfillment, payment webhooks, admin order screens]

actuals:
  tokens: 10181
  tasks: 2
  commits: 2

plan_head_before: e43d24420468a294c2863eea0c6636c77fdd3226
plan_head_after: 5fc894de68e4efba36ee63add416e57390feea2d

tech-stack:
  added: []
  patterns:
    - extend_hold marks hold_kind for idempotent lengthening without shortening
    - checkout getStatus before authorize on retries avoids a second charge
    - payment_event is a host service with no HTTP route

key-files:
  created: []
  modified:
    - plugins/inventory/plugin.json
    - plugins/inventory/src/allocate.ts
    - plugins/inventory/src/index.ts
    - plugins/inventory/test/inventory.test.ts
    - plugins/orders/plugin.json
    - plugins/orders/src/checkout.ts
    - plugins/orders/src/payments.ts
    - plugins/orders/src/index.ts
    - plugins/orders/test/payments.test.ts
    - plugins/orders/test/checkout.test.ts
    - plugins/payment-manual/src/index.ts
    - docs/plugins/orders.md

key-decisions:
  - "hold_kind on reservations makes extend_hold idempotent per kind without shortening"
  - "Pending placement skips commit, order.placed, and capture until payment_event"
  - "payment_event has no route; only the host may call it"

patterns-established:
  - "Async authorize → pending order → payment_event resolves with applyOrderChange"
  - "Retry path reconciles via getStatus before authorize"

requirements-completed: [ORD-05]

coverage:
  - id: D1
    description: extend_hold lengthens held reservations for pending kind, is idempotent, skips settled rows
    requirement: ORD-05
    verification:
      - kind: unit
        ref: plugins/inventory/test/inventory.test.ts#extend_hold lengthens held reservations for pending payments
        status: pass
      - kind: unit
        ref: plugins/inventory/test/inventory.test.ts#extend_hold leaves committed and released rows alone; unknown attempts are not_found
        status: pass
    human_judgment: false
  - id: D2
    description: Pending authorize creates unpaid pending order with extended hold; payment_event opens, cancels, no-ops, and not_found
    requirement: ORD-05
    verification:
      - kind: unit
        ref: plugins/orders/test/checkout.test.ts#a pending authorization creates a pending unpaid order with an extended hold
        status: pass
      - kind: unit
        ref: plugins/orders/test/payments.test.ts#a repeated authorized event changes nothing
        status: pass
      - kind: unit
        ref: plugins/orders/test/payments.test.ts#failed cancels the order and releases the hold
        status: pass
    human_judgment: false
  - id: D3
    description: Crash after provider authorize before finalize retries with getStatus and no second charge
    requirement: ORD-05
    verification:
      - kind: unit
        ref: plugins/orders/test/checkout.test.ts#a crash after the provider authorize and before finalize retries without a second charge
        status: pass
    human_judgment: false
  - id: D4
    description: Docs cover pending orders and state that no event announces a pending order that later opens
    requirement: ORD-05
    verification:
      - kind: other
        ref: docs/plugins/orders.md#Pending Orders and Payment Events
        status: pass
    human_judgment: false

duration: 7min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 28: Pending orders and payment events Summary

**Asynchronous payments create pending orders with a longer inventory hold and resolve through an idempotent `payment_event` host service.**

## Performance

- **Duration:** 7 min
- **Started:** 2026-12-06T01:17:47Z
- **Completed:** 2026-12-06T01:24:41Z
- **Tasks:** 2
- **Files modified:** 12

## Accomplishments
- Inventory `extend_hold` lengthens held reservations by kind (pending default 3 days), never shortens, and is idempotent via `hold_kind`
- Checkout accepts `pending` authorize answers, extends the hold, places unpaid pending orders, and skips commit/capture/`order.placed`
- `payment_event` opens or cancels pending orders through `applyOrderChange`; retries use `getStatus` so a crash after authorize does not double-charge

## Task Commits

Each task was committed atomically:

1. **Task 1: Inventory service to extend a hold** - `39964a2` (feat)
2. **Task 2: Pending orders and the payment event service** - `5fc894d` (feat)

## Files Created/Modified
- `plugins/inventory/src/allocate.ts` - `extendHold` implementation
- `plugins/inventory/src/index.ts` / `plugin.json` - service and `hold_kind` column
- `plugins/orders/src/payments.ts` - `placementPlan`, `extendPendingHold`, `paymentEvent`
- `plugins/orders/src/checkout.ts` - pending branch, getStatus reconciliation, finalize skip for pending
- `plugins/orders/src/index.ts` / `plugin.json` - `payment_event` service
- `plugins/payment-manual/src/index.ts` - `tok_pending` test convention
- `docs/plugins/orders.md` - pending orders and payment events section
- matching inventory and orders tests

## Decisions Made
- Added nullable `hold_kind` so a second `extend_hold` with a later clock does not move expiry
- Pending placement leaves `committed`/`emitted` false and skips finalize side effects until `payment_event`
- Manual payment provider accepts `tok_pending` so checkout integration can exercise the pending path

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added `tok_pending` on payment-manual**
- **Found during:** Task 2
- **Issue:** payment-manual never answered `pending`, so the multi-plugin checkout test could not exercise the pending branch
- **Fix:** Treat `tok_pending` like the existing `tok_fail` test convention
- **Files modified:** `plugins/payment-manual/src/index.ts`
- **Verification:** checkout pending test passes; payment slot suite still green
- **Committed in:** `5fc894d`

**2. [Rule 2 - Missing Critical] Added `hold_kind` for idempotent extend**
- **Found during:** Task 1
- **Issue:** without a marker, a second `extend_hold` with a later clock would lengthen again
- **Fix:** nullable `hold_kind` column; skip update when kind already matches
- **Files modified:** `plugins/inventory/plugin.json`, `plugins/inventory/src/allocate.ts`
- **Verification:** double-call test asserts same expiry and `extended: 0`
- **Committed in:** `39964a2`

---

**Total deviations:** 2 auto-fixed (2 missing critical)
**Impact on plan:** Both required for the stated idempotency and pending checkout behaviors. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
Pending async payments are ready for webhook/provider wiring and fulfillment against pending vs open orders. Wave peer plan 05-30 can proceed on the shared tree.

## Self-Check: PASSED

- `plugins/inventory/src/allocate.ts` FOUND
- `plugins/orders/src/payments.ts` FOUND
- `docs/plugins/orders.md` FOUND
- commit `39964a2` FOUND
- commit `5fc894d` FOUND

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Completed: 2026-12-06*
