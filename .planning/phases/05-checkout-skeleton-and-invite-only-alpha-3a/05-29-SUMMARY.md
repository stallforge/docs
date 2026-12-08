---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 29
subsystem: orders
tags: [orders, numbering, purge, draft, test-mode, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: order states, payment ledger, checkout saga, bootCommerce seams
provides:
  - Live and test order number series with void-on-purge
  - Staff draft orders and convert-to-open flow
  - PostgreSQL orders e2e covering the full orders core
affects: [fulfillment, admin order screens, test-mode operations]

actuals:
  tokens: 19805
  tasks: 3
  commits: 6

plan_head_before: ab0753dce81a5af3a8747d4e8276330afd4feb7d
plan_head_after: a2395fde5f6517a023780dada1dac721c46b75cd

tech-stack:
  added: []
  patterns:
    - allocate last with attempt id as document id so retries reuse the number
    - purge voids numbers and deletes only is_test rows in batches of 100
    - draft writes order then change then lines; convert reuses checkout steps

key-files:
  created:
    - plugins/orders/src/numbering.ts
    - plugins/orders/src/draft.ts
    - plugins/orders/test/numbering.test.ts
    - plugins/orders/test/draft.test.ts
    - packages/runtime/test/e2e/orders.e2e.test.mjs
    - packages/runtime/test/fixtures/pending-payment/plugin.json
    - packages/runtime/test/fixtures/pending-payment/src/index.ts
  modified:
    - plugins/orders/plugin.json
    - plugins/orders/src/index.ts
    - plugins/orders/src/checkout.ts
    - plugins/orders/test/checkout.test.ts
    - packages/runtime/test/e2e/checkout.e2e.test.mjs
    - docs/plugins/orders.md

key-decisions:
  - "Series names are order and order_test (underscore only)"
  - "Purge voids by attempt id and never deletes issued number rows"
  - "Draft order.placed emit carries only order_id to match the event catalog"

patterns-established:
  - "Mode is sticky on the checkout attempt via is_test"
  - "pending-payment fixture settles through orders.payment_event"

requirements-completed: [ORD-10, NUM-05, TST-01, TST-03]

coverage:
  - id: D1
    description: Live and test series allocate by attempt id; purge deletes only test rows and voids numbers without reissue
    requirement: NUM-05
    verification:
      - kind: unit
        ref: plugins/orders/test/numbering.test.ts#a voided number is never allocated again
        status: pass
      - kind: unit
        ref: plugins/orders/test/numbering.test.ts#deletes only test rows, voids their numbers and keeps the live order
        status: pass
    human_judgment: false
  - id: D2
    description: Staff drafts convert through reserve and authorize; short stock leaves the draft; delete only works for drafts
    requirement: ORD-10
    verification:
      - kind: unit
        ref: plugins/orders/test/draft.test.ts#a short stock line is conflict, the draft stays and nothing is issued or authorized
        status: pass
      - kind: unit
        ref: plugins/orders/test/draft.test.ts#moves a draft to open with a number and an authorization row
        status: pass
    human_judgment: false
  - id: D3
    description: PostgreSQL e2e proves checkout, pending payment, capture modes, purge and draft conversion
    requirement: TST-01
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/orders.e2e.test.mjs#orders core: checkout, pending, capture, purge and draft on PostgreSQL
        status: pass
    human_judgment: false
  - id: D4
    description: Test mode uses order_test series and purge removes test orders while live survives
    requirement: TST-03
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/orders.e2e.test.mjs#orders core: checkout, pending, capture, purge and draft on PostgreSQL
        status: pass
      - kind: unit
        ref: plugins/orders/test/numbering.test.ts#deletes only test rows, voids their numbers and keeps the live order
        status: pass
    human_judgment: false

duration: 9min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 29: Orders numbering, drafts and PostgreSQL proof Summary

**Orders get gapless per-series numbers, test orders purge without reissue, staff drafts convert to open orders, and the whole core is proven on PostgreSQL 18.**

## Performance

- **Duration:** 9 min
- **Tasks:** 3/3
- **Commits:** 6

## Accomplishments

- Number series `order` / `order_test` with allocate-last by attempt id, sticky `is_test`, and purge with confirm phrase
- Staff draft create / convert / delete routes with short-stock and idempotency coverage
- `orders.e2e.test.mjs` plus `pending-payment` fixture on PostgreSQL; docs finished with Try It and links

## Task Commits

| Task | Commit | SHA |
|------|--------|-----|
| 1 Number series, test mode and purge | feat(orders): add number series, test mode and purge | 0834fd4 |
| 2 Staff drafts and conversion | feat(orders): add staff-created orders and conversion | 20e226f |
| 3 Draft emit catalog fix | fix(orders): emit draft placement with catalog payload | af188ec |
| 3 PostgreSQL proof | test(runtime): prove the orders core on postgres | 6ae3ea8 |
| 3 Docs | docs: finish the orders plugin page | b0e9ec6 |
| Rule 1 checkout e2e | fix(runtime): align checkout e2e with manual capture | a2395fd |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Draft `order.placed` payload rejected by event catalog**
- **Found during:** Task 3 e2e
- **Issue:** Draft finalize emitted `{ order_id, number }`; catalog allows only `order_id`
- **Fix:** Emit `{ order_id }` only
- **Files modified:** `plugins/orders/src/draft.ts`
- **Commit:** af188ec

**2. [Rule 1 - Bug] Checkout e2e assumed authorized under default automatic capture**
- **Found during:** Task 3 full `test:e2e`
- **Issue:** Default `capture_mode` is automatic so payment_state became `captured`; ledger status is `succeeded` not `authorized`
- **Fix:** Pin `capture_mode` to manual and assert ledger status `succeeded`
- **Files modified:** `packages/runtime/test/e2e/checkout.e2e.test.mjs`
- **Commit:** a2395fd

**3. [Rule 3 - Blocking] E2e suites still defined series name `live`**
- **Found during:** Task 1
- **Issue:** Checkout now allocates `order` / `order_test`
- **Fix:** Updated all commerce e2e files that define number series
- **Files modified:** checkout, cart, customers, inventory-race, pricing, shipping, tax e2e tests
- **Commit:** 0834fd4

## TDD Gate Compliance

Tasks 1–2 are `tdd="true"` on an `execute` plan (`tdd_mode` false in init). RED→GREEN was followed in-session (numbering and draft tests written against the drafted API, then implementation); combined feat commits per monorepo “test with runtime change” rule rather than separate RED commits.

## Verification

- `npm test -w @stallforge/orders` — pass (91)
- `npm run typecheck -w @stallforge/orders` — pass
- `npm run test:route-policy` — pass (96 routes)
- `npm run lint` / `plan-ids:check` / `brand:check` / `test:import-boundary` — pass
- `npm run test:e2e` with local PostgreSQL 18 (`PG_TEST_URL`, `PG_PLUGIN_BUNDLE`) — pass (15)
- Hosted CI — NOT RUN

## Self-Check: PASSED

- FOUND: `plugins/orders/src/numbering.ts`, `plugins/orders/src/draft.ts`, `packages/runtime/test/e2e/orders.e2e.test.mjs`, `05-29-SUMMARY.md`
- FOUND commits: 0834fd4, 20e226f, af188ec, 6ae3ea8, b0e9ec6, a2395fd (ancestors of HEAD)
