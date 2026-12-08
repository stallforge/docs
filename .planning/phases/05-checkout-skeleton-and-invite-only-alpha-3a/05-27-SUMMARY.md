---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 27
subsystem: orders
tags: [orders, states, transitions, change-ledger, payments, capture, refunds]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: orders checkout saga, host states area, payment-manual slot
provides:
  - Four order state dimensions with manifest transitions
  - Transition engine and append-only change ledger
  - Payment ledger with capture modes and refunds
affects: [fulfillment, returns, admin order screens, checkout finalize]

actuals:
  tokens: 25677
  tasks: 2
  commits: 2

plan_head_before: 597c034dee45618bcefec1f65db0368d88f80558
plan_head_after: e43d24420468a294c2863eea0c6636c77fdd3226

tech-stack:
  added: []
  patterns:
    - applyOrderChange batches order update, transition rows and change row under version_is
    - payment ledger claims pending rows by op_key before calling the provider
    - memorySdk double backs unit tests with the contract reference store

key-files:
  created:
    - plugins/orders/src/transitions.ts
    - plugins/orders/src/payments.ts
    - plugins/orders/test/transitions.test.ts
    - plugins/orders/test/payments.test.ts
    - plugins/orders/test/support/memory-sdk.ts
  modified:
    - plugins/orders/plugin.json
    - plugins/orders/src/checkout.ts
    - plugins/orders/src/index.ts
    - plugins/orders/test/checkout.test.ts
    - plugins/orders/package.json
    - plugins/orders/tsconfig.json
    - plugins/cart/src/index.ts
    - docs/plugins/orders.md

key-decisions:
  - "Change seq equals the order row version after each applyOrderChange write"
  - "precondition_failed and version_conflict both map to conflict with stale_version"
  - "Capture replay checks op_key before the payment_state guard"
  - "Authorization ledger rows use status succeeded so totals count them"

patterns-established:
  - "Every order mutation goes through applyOrderChange; payments call it for state moves"
  - "memorySdk in orders/test/support for unit tests that need version_is batches"

requirements-completed: [ORD-01, ORD-03, ORD-06, CDM-06, CDM-07]

coverage:
  - id: D1
    description: Four dimensions declared; disallowed and stale transitions write nothing; change seq is gapless
    requirement: ORD-01
    verification:
      - kind: unit
        ref: plugins/orders/test/transitions.test.ts#a stale order from version_is is conflict with stale_version and writes nothing
        status: pass
      - kind: unit
        ref: plugins/orders/test/transitions.test.ts#ten transitions leave gapless change versions equal to the order version
        status: pass
    human_judgment: false
  - id: D2
    description: Checkout places open/authorized (or captured) with email, billing and null guest customer_id; initial change repairs after crash
    requirement: ORD-03
    verification:
      - kind: unit
        ref: plugins/orders/test/checkout.test.ts#a guest order stores null customer_id with email and billing address
        status: pass
      - kind: unit
        ref: plugins/orders/test/checkout.test.ts#a crash between order insert and initial change is repaired on retry
        status: pass
    human_judgment: false
  - id: D3
    description: Payment ledger arithmetic, three capture modes, partial capture and refund above captured refused
    requirement: ORD-06
    verification:
      - kind: unit
        ref: plugins/orders/test/payments.test.ts#a refund above the captured amount is bad_input and calls no provider
        status: pass
      - kind: unit
        ref: plugins/orders/test/payments.test.ts#automatic: captures after placement and a second call is a replay
        status: pass
    human_judgment: false
  - id: D4
    description: createSession carries test_mode; capture and refund routes declare orders:write
    requirement: CDM-06
    verification:
      - kind: unit
        ref: plugins/orders/test/payments.test.ts#test_mode follows the store mode and the capture method follows the capture mode
        status: pass
      - kind: other
        ref: npm run test:route-policy
        status: pass
    human_judgment: false
  - id: D5
    description: Change ledger append-only and every orders write tagged from applyOrderChange including payments
    requirement: CDM-07
    verification:
      - kind: unit
        ref: plugins/orders/test/payments.test.ts#capture and refund tag every orders update
        status: pass
    human_judgment: false

duration: 45min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 27: Order states and payment ledger Summary

Orders move through validated state dimensions with a versioned change ledger, and payments are a ledger with selectable capture timing and refunds.

## Performance

- **Duration:** 45 min
- **Started:** 2026-12-06T01:09:49Z
- **Completed:** 2026-12-06T01:50:00Z
- **Tasks:** 2
- **Files modified:** 14

## Accomplishments

- Four state dimensions (order, payment, fulfillment, return) with declared transitions, `POST /orders/:id/transition`, and an append-only `order_changes` ledger keyed by `(order_id, seq)`.
- Payment ledger with automatic / on_fulfillment / manual capture, `POST /orders/:id/capture` and `/refund`, and `test_mode` on every session.
- Docs cover dimensions, the transition log, the change ledger, and capture modes.

## Task Commits

1. **Task 1: State dimensions, transition log, change ledger and order columns** - `94e544a` (feat)
2. **Task 2: Payment ledger, capture timing and the provider test-mode flag** - `e43d244` (feat)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Checkout seed lacked shipping address and reused zones incorrectly**
- **Found during:** Task 1
- **Issue:** Existing checkout tests failed without a shipping address; creating a new US zone per cart left later options unusable for the destination.
- **Fix:** Load customers, set a shipping address in seedCart, and reuse one shipping option across kill/retry iterations.
- **Files modified:** `plugins/orders/test/checkout.test.ts`
- **Commit:** `94e544a`

**2. [Rule 2 - Missing critical]**
- **Found during:** Task 1
- **Issue:** Cart snapshot omitted `customer_id` while orders need to copy it.
- **Fix:** Include `customer_id` on the cart snapshot return.
- **Files modified:** `plugins/cart/src/index.ts`
- **Commit:** `94e544a`

**3. [Rule 1 - Bug] Capture replay failed after automatic capture**
- **Found during:** Task 2
- **Issue:** `captureOrder` refused already-captured payment before checking `op_key` replay.
- **Fix:** Check succeeded `op_key` before the payment_state guard.
- **Files modified:** `plugins/orders/src/payments.ts`
- **Commit:** `e43d244`

## TDD Gate Compliance

Plan frontmatter is `type: execute` with `tdd="true"` on tasks; `TDD_MODE` from init was false so the runtime MVP TDD gate did not fire. Behavior was covered by unit tests committed with each feat (monorepo rule: runtime change and its test in the same commit).

## Known Stubs

None.

## Threat Flags

None beyond the plan threat model (T-5-31, T-5-33 mitigated by version_is + batch ledger writes).

## Self-Check: PASSED

- FOUND: `plugins/orders/src/transitions.ts`
- FOUND: `plugins/orders/src/payments.ts`
- FOUND: `plugins/orders/test/transitions.test.ts`
- FOUND: `plugins/orders/test/payments.test.ts`
- FOUND: `94e544a` (ancestor of HEAD)
- FOUND: `e43d244` (HEAD)
