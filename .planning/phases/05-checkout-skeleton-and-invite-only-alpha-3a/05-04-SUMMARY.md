---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 04
subsystem: checkout
tags: [cart, orders, checkout, idempotency, postgres, outbox, money, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: catalog, pricing, inventory, payment-manual, tax-manual, shipping-manual, bootCommerce, seam probe
provides:
  - Cart plugin with server-side snapshot through catalog, pricing, tax and fulfillment
  - Orders plugin with checkout saga, immutable option-a snapshot and order.placed outbox event
  - PostgreSQL checkout e2e covering place, replay and failed authorization
  - docs/start-here.md from install to a placed test order
affects:
  - checkout race and reconciliation work
  - later order read models and change ledger
  - invite-only alpha storefront path

actuals:
  tokens: 22396
  tasks: 4
  commits: 4

plan_head_before: f8f8937bbe5bcf336be31b0b51ec87f7ac8b3258
plan_head_after: 946a40a328c65c89eae0a1e47e7040a932838761

tech-stack:
  added: []
  patterns:
    - Option-a order schema: typed money and identity columns, JSON for tax lines and ship_to, snapshot_version integer
    - Checkout attempt row with committed and emitted flags so finalize re-runs only unfinished steps
    - Outbox reads under PostgreSQL RLS must use a scoped store transaction

key-files:
  created:
    - plugins/cart/plugin.json
    - plugins/cart/src/index.ts
    - plugins/cart/test/cart.test.ts
    - plugins/orders/plugin.json
    - plugins/orders/src/checkout.ts
    - plugins/orders/src/index.ts
    - plugins/orders/test/checkout.test.ts
    - packages/runtime/test/e2e/checkout.e2e.test.mjs
    - docs/start-here.md
  modified:
    - packages/contracts/event-catalog.json
    - packages/plugin-sdk/src/host-fake.mjs
    - packages/plugin-sdk/src/conformance/testkit-adapter.mjs
    - packages/plugin-sdk/types/conformance.d.ts
    - plugins/payment-manual/src/index.ts
    - package-lock.json

key-decisions:
  - "Owner chose option-a: typed money and identity columns, JSON snapshots, snapshot_version integer"
  - "Order number uniqueness is on (series, number), not number alone"
  - "Payment token tok_fail is the manual-provider decline convention for tests"

patterns-established:
  - "Cart snapshot is computed at call time; carts store no totals"
  - "Checkout attempt_id equals the Idempotency-Key; finalize is flag-gated"
  - "Single-entry plugin twins keep checkout.ts and index.ts identical for the loader entry"

requirements-completed: [COR-04, COR-09, COR-10, SEC-02, CDM-02, ORD-04]

coverage:
  - id: D1
    description: Cart plugin builds carts and prices through a server-side snapshot without client-supplied prices
    requirement: COR-04
    verification:
      - kind: unit
        ref: npm test -w @stallforge/cart
        status: pass
    human_judgment: false
  - id: D2
    description: One checkout POST on PostgreSQL places an order with stock commit, payment authorization, number and order.placed
    requirement: COR-09
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/checkout.e2e.test.mjs#checkout: place an order on PostgreSQL with replay and failure paths
        status: pass
    human_judgment: false
  - id: D3
    description: Idempotency key replay returns the same order with no second payment, hold or outbox row
    requirement: COR-10
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/checkout.e2e.test.mjs#replay
        status: pass
      - kind: unit
        ref: npm test -w @stallforge/orders
        status: pass
    human_judgment: false
  - id: D4
    description: Checkout without an idempotency key is refused; client totals are refused; failed auth leaves no order
    requirement: SEC-02
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/checkout.e2e.test.mjs#failure paths
        status: pass
    human_judgment: false
  - id: D5
    description: Order lines carry immutable snapshot fields with snapshot_version 1
    requirement: CDM-02
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/checkout.e2e.test.mjs#snapshot fields
        status: pass
    human_judgment: false
  - id: D6
    description: Order number is allocated from the live store series at checkout
    requirement: ORD-04
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/checkout.e2e.test.mjs#order.number
        status: pass
    human_judgment: false
  - id: D7
    description: Start-here docs cover install, PostgreSQL e2e boot and manual payment
    verification:
      - kind: other
        ref: npm run plan-ids:check && npm run brand:check
        status: pass
    human_judgment: false

duration: 55min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 04: Checkout End-to-End Summary

Cart and orders plugins place a real order on PostgreSQL through reserve, authorize, allocate, immutable snapshot write, stock commit and order.placed, with safe idempotent retries.

## Performance

- **Duration:** 55 min
- **Started:** 2026-12-05T22:45:00Z
- **Completed:** 2026-12-05T23:25:56Z
- **Tasks:** 4/4
- **Files modified:** 21

## Accomplishments

- Cart plugin creates carts, merges lines, stores a shipping option and prices through `snapshot`
- Orders checkout saga writes option-a snapshot rows, commits stock and emits `order.placed`
- PostgreSQL e2e proves place, replay, missing key, client total refusal, reprice and decline
- `docs/start-here.md` walks from install to the checkout e2e command

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Owner picks order snapshot shape** - (no monorepo commit; owner chose option-a before execution)
2. **Task 2: Cart plugin with server-side snapshot** - `bb6968b` (feat)
3. **Task 3: Checkout end to end on PostgreSQL** - `caed89e` (feat); brand-literal fix `d812435` (fix)
4. **Task 4: First docs page** - `946a40a` (docs)

## Files Created/Modified

- `plugins/cart/*` - required cart plugin and unit tests
- `plugins/orders/*` - required orders plugin, checkout saga and unit tests
- `packages/runtime/test/e2e/checkout.e2e.test.mjs` - PostgreSQL checkout e2e
- `packages/contracts/event-catalog.json` - `order.placed` payload schema
- `plugins/payment-manual/src/index.ts` - `tok_fail` decline convention
- `packages/plugin-sdk` testkit/conformance - `numberSeries` passthrough for orders tests
- `docs/start-here.md` - install to test order

## Decisions Made

- Owner chose option-a (typed money/identity columns, JSON for structured snapshots, `snapshot_version`)
- Unique order numbers are scoped by `(series, number)` so live and test series can both start at 1
- Manual payment declines when the authorize token is exactly `tok_fail`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Catalogued `order.placed`**
- **Found during:** Task 3 (checkout e2e outbox assert)
- **Issue:** Emit worked without a catalog entry, but domain events should be validated and discoverable
- **Fix:** Added `order.placed` with `{ order_id }` payload schema to `event-catalog.json`
- **Files modified:** `packages/contracts/event-catalog.json`
- **Commit:** `caed89e`

**2. [Rule 1 - Bug] Outbox query ignored PostgreSQL RLS**
- **Found during:** Task 3 (e2e)
- **Issue:** Unscoped `store.all` on `event_outbox` returned zero rows while scoped `outbox.counts` showed pending events
- **Fix:** Query outbox inside `store.transaction(..., { scope: { tenant_id, store_id } })`
- **Files modified:** `packages/runtime/test/e2e/checkout.e2e.test.mjs`
- **Commit:** `caed89e`

**3. [Rule 1 - Bug] Brand literal in kill-switch key**
- **Found during:** Task 4 (`brand:check`)
- **Issue:** `__stallforge_orders_kill_after__` failed the brand check
- **Fix:** Renamed to `__orders_kill_after__`
- **Files modified:** `plugins/orders/src/checkout.ts`, `plugins/orders/src/index.ts`
- **Commit:** `d812435`

**4. [Rule 2 - Missing critical] Testkit number series and payment decline**
- **Found during:** Task 3 (unit and e2e setup)
- **Issue:** Orders tests need a defined live series and a deterministic authorize failure
- **Fix:** Conformance adapter accepts `numberSeries`; payment-manual declines on `tok_fail`
- **Files modified:** `packages/plugin-sdk/src/conformance/testkit-adapter.mjs`, `packages/plugin-sdk/types/conformance.d.ts`, `plugins/payment-manual/src/index.ts`
- **Commit:** `caed89e`

## Threat Flags

None beyond the plan threat model. Checkout still requires an idempotency key; payment tokens are not persisted on ledger rows.

## Self-Check: PASSED

- FOUND: `plugins/cart/src/index.ts`
- FOUND: `plugins/orders/src/checkout.ts`
- FOUND: `packages/runtime/test/e2e/checkout.e2e.test.mjs`
- FOUND: `docs/start-here.md`
- FOUND: `bb6968b` (ancestor of HEAD)
- FOUND: `caed89e` (ancestor of HEAD)
- FOUND: `d812435` (ancestor of HEAD)
- FOUND: `946a40a` (HEAD)
