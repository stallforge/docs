---
phase: 06-remaining-core-plugins-3b
plan: 03
subsystem: fulfillment
tags: [fulfillment-records, orders, timeline, erasure, refund, cancel, notes, plugins]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: "orders 0.2.0 services (get_order_for_staff, list_order_changes, set_fulfillment_state, cancel_order, refund_order, update_order_contact, list_by_customer) and catalogued order.shipped / privacy erasure events"
provides:
  - "@stallforge/fulfillment-records@0.1.0 core plugin with race-free partial fulfillments, lifecycle, operator cancel/refund/contact/notes, derived timeline, and privacy erasure"
  - "Stub orders plugin for isolated fulfillment-records tests plus real-orders checkout integration test"
  - "docs/plugins/fulfillment-records.md linked from docs/index.md"
affects: [returns, admin, storefront, orders, privacy]

actuals:
  tokens: 35125
  tasks: 3
  commits: 4
  plan_head_before: 9c2c5a9cafe98fa2c5c7d6d3cdbbc62d2c4ad1d9
  plan_head_after: 5deaebcad101c11fa8480f6e7eaf9bafbaba00a8

tech-stack:
  added: []
  patterns:
    - "Atomic adjust guard on fulfilled_lines.fulfilled_qty inside data.batch with order_holds row_absent precondition"
    - "Operator order mutations only via orders services; audit and events carry ids and field names, never free text"
    - "Timeline rebuilt on read from list_order_changes plus own tables, capped at 1000 rows per source with truncated flag"

key-files:
  created:
    - stallforge-monorepo/plugins/fulfillment-records/plugin.json
    - stallforge-monorepo/plugins/fulfillment-records/package.json
    - stallforge-monorepo/plugins/fulfillment-records/src/common.ts
    - stallforge-monorepo/plugins/fulfillment-records/src/fulfillments.ts
    - stallforge-monorepo/plugins/fulfillment-records/src/lifecycle.ts
    - stallforge-monorepo/plugins/fulfillment-records/src/actions.ts
    - stallforge-monorepo/plugins/fulfillment-records/src/timeline.ts
    - stallforge-monorepo/plugins/fulfillment-records/src/erasure.ts
    - stallforge-monorepo/plugins/fulfillment-records/src/index.ts
    - stallforge-monorepo/plugins/fulfillment-records/test/support/orders-stub/src/index.ts
    - stallforge-monorepo/plugins/fulfillment-records/test/fulfillments.test.ts
    - stallforge-monorepo/plugins/fulfillment-records/test/lifecycle.test.ts
    - stallforge-monorepo/plugins/fulfillment-records/test/actions.test.ts
    - stallforge-monorepo/plugins/fulfillment-records/test/timeline.test.ts
    - stallforge-monorepo/plugins/fulfillment-records/test/erasure.test.ts
    - stallforge-monorepo/plugins/fulfillment-records/test/orders-integration.test.ts
    - stallforge-monorepo/docs/plugins/fulfillment-records.md
  modified:
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Carrier and tracking number stay after erasure; provider_data and tracking_url are cleared"
  - "Staff actor falls back to the string staff until the runtime forwards the staff actor on plugin routes"
  - "Guest orders never linked to a customer id are out of reach for event-driven erasure in this plugin"

patterns-established:
  - "Orders stub shares a globalThis call log so concurrent host and test imports see one map without racing stub_orders.version"
  - "Erasure failure assertions use callHandler because host emitExternal swallows subscriber errors"

requirements-completed: [FUL-01, FUL-02, ORD-07, ORD-08, ORD-09, ORD-11, COR-13]

coverage:
  - id: D1
    description: "Race-free partial fulfillments with atomic adjust guard, idempotent create, and order_holds canceling block"
    requirement: FUL-01
    verification:
      - kind: unit
        ref: "plugins/fulfillment-records/test/fulfillments.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Fulfillment lifecycle (ship/deliver/cancel) syncs orders fulfillment state and emits catalogued order.shipped fields only"
    requirement: FUL-01
    verification:
      - kind: unit
        ref: "plugins/fulfillment-records/test/lifecycle.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Operator cancel, refund, contact edit, and append-only notes go through orders services with id-only audit and events"
    requirement: FUL-02
    verification:
      - kind: unit
        ref: "plugins/fulfillment-records/test/actions.test.ts"
        status: pass
      - kind: integration
        ref: "plugins/fulfillment-records/test/orders-integration.test.ts#orders integration: partial fulfill, refund replay, cancel, timeline without contact_index"
        status: pass
    human_judgment: false
  - id: D4
    description: "Derived timeline merges ledger and plugin records, skips contact_index, pages with before cursor, and sets truncated over 1000 source rows"
    requirement: ORD-08
    verification:
      - kind: unit
        ref: "plugins/fulfillment-records/test/timeline.test.ts"
        status: pass
    human_judgment: false
  - id: D5
    description: "privacy.erasure_requested redacts this plugin's notes, refund reasons, and provider blobs for one customer and emits privacy.erasure_completed idempotently"
    requirement: COR-13
    verification:
      - kind: unit
        ref: "plugins/fulfillment-records/test/erasure.test.ts"
        status: pass
    human_judgment: false
  - id: D6
    description: "Plugin docs cover routes, policies, events, and known limits without plan identifiers"
    verification:
      - kind: other
        ref: "ls docs/plugins/fulfillment-records.md"
        status: pass
    human_judgment: false

duration: ~90min
completed: 2026-12-07
status: complete
commits: 4
plan_head_before: 9c2c5a9cafe98fa2c5c7d6d3cdbbc62d2c4ad1d9
plan_head_after: 5deaebcad101c11fa8480f6e7eaf9bafbaba00a8
---

# Phase 06 Plan 03: Fulfillment Records Summary

Race-free fulfillment-records plugin with partial fulfillments, operator cancel/refund/contact/notes, a derived order timeline, and event-driven erasure against the orders 0.2.0 services.

## Performance

- **Duration:** ~90 min (continuation finished Task 3 after Tasks 1–2)
- **Started:** 2026-12-07 (prior wave)
- **Completed:** 2026-12-07T19:47:00Z (approx.)
- **Tasks:** 3/3
- **Files modified:** 23 (measured across plan head range)

## Accomplishments

- Atomic over-fulfillment guard under concurrent creates; cancel hold blocks new fulfillments
- Operator cancel/refund/contact/notes call only orders services; audits omit personal text
- Timeline and erasure ship with real-orders checkout integration and plugin docs

## Task Commits

1. **Task 1: Create a fulfillment end to end with the race-free quantity guard** - `c619663` (feat)
2. **Task 2: Lifecycle and operator order actions (TDD RED then GREEN)** - `8066496` (test), `a0cf7e2` (feat)
3. **Task 3: Timeline, erasure, docs, orders integration** - `5deaebc` (feat)

**Plan metadata:** skipped (`commit_docs: false` — `.planning/` stays uncommitted)

## Files Created/Modified

- `plugins/fulfillment-records/` — new workspace package (manifest, sources, stub, tests)
- `docs/plugins/fulfillment-records.md` — operator-facing plugin docs
- `docs/index.md` — link to fulfillment records
- `package-lock.json` — workspace entry (Task 1)

## Decisions Made

Followed the accepted owner decisions in the plan: carrier/tracking stay after erasure; staff actor is `staff`; guest orders without a customer id are out of erasure reach; uncatalogued emit events carry ids only.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Truncation fixture exceeded stub JSON column limits**
- **Found during:** Task 3 (timeline truncated test)
- **Issue:** Seeding 1001 ledger rows into the stub `payload` JSON column failed host validation
- **Fix:** Stub accepts `change_count` and synthesizes rows in `list_order_changes`
- **Files modified:** `test/support/orders-stub/src/index.ts`, `test/timeline.test.ts`, `test/helpers.ts`
- **Commit:** `5deaebc`

**2. [Rule 1 - Bug] Second checkout in integration failed shipping selection**
- **Found during:** Task 3 (orders-integration)
- **Issue:** Creating a second US zone made `pickZone` miss the new option, so shipping was never set
- **Fix:** Create one shipping option and reuse it for both placed orders; assert PUT shipping status
- **Files modified:** `test/orders-integration.test.ts`
- **Commit:** `5deaebc`

**3. [Rule 2 - Correctness] Brand literal in stub globalThis key**
- **Found during:** Task 3 (`brand:check`)
- **Issue:** Call-log key contained a brand literal outside the brand module
- **Fix:** Renamed to `__fulfillment_records_orders_stub_calls`
- **Files modified:** `test/support/orders-stub/src/index.ts`
- **Commit:** `5deaebc`

**4. [Rule 3 - Blocking] emitExternal swallows subscriber errors**
- **Found during:** Task 3 (erasure failure test)
- **Issue:** Host dispatch catches subscriber failures, so `assert.rejects(emitExternal)` never fires
- **Fix:** Assert propagation via `callHandler('…', 'onErasureRequested', …)`; happy-path still uses `emitExternal`
- **Files modified:** `test/erasure.test.ts`
- **Commit:** `5deaebc`

### Other deviations

- Task 3 is marked `tdd="true"` in the plan; RED and GREEN landed in one continuation commit (`5deaebc`) rather than separate RED/GREEN commits (Task 2 kept the separate RED commit).

## Test Results

| Check | Result |
| --- | --- |
| `npm test -w @stallforge/fulfillment-records` | pass (38 tests) |
| `npm run typecheck -w @stallforge/fulfillment-records` | pass |
| `npm run lint -w @stallforge/fulfillment-records` | pass |
| `npm run plan-ids:check -w @stallforge/fulfillment-records` | pass |
| `npm run brand:check -w @stallforge/fulfillment-records` | pass |
| `npm run test:route-policy` | pass |
| `npm run format` | pass |
| `npm run ci:local` | pass (13 stages: actionlint, zizmor, biome, sweep:preflight, act:lint, act:typecheck, act:unit, act:contract, act:route-policy, act:import-boundary, act:conformance-sqlite, act:conformance-pg18, sweep:leak-check) |
| `npm run test:e2e` (PostgreSQL) | **not run** (no database supplied) |
| database-postgres image-plugins re-pin | **not needed** (bundle not changed) |

## Self-Check: PASSED

- Found: `docs/plugins/fulfillment-records.md`, `src/timeline.ts`, `src/erasure.ts`, timeline/erasure/orders-integration tests
- Found commits: `c619663`, `8066496`, `a0cf7e2`, `5deaebc` (all ancestors of HEAD)
- Acceptance greps: `contact_index` count 1 in timeline.ts; `privacy.erasure_completed` count 1 in plugin.json

## Known Stubs

None that block the plan goal. The orders stub under `test/support/` is intentional test scaffolding, not production code.

## Threat Flags

None beyond the plan register (T-06-80–T-06-87). Residual accepted risk: unclaimed guest orders are not redacted by this plugin's event path.
