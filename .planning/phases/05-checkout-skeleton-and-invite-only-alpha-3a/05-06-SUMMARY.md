---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 06
subsystem: pricing
tags: [pricing, tiers, quantity-rules, price-changed, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: pricing tracer, catalog price.changed handler, commerce boot, checkout e2e
provides:
  - Pure pickPrice resolver over market, group, window and min_quantity
  - Variant quantity rules enforced in price_lines before lookup
  - price.changed emit on every price write and delete
  - PostgreSQL pricing e2e and docs/plugins/pricing.md
affects: [cart snapshot, checkout totals, catalog list filters]

actuals:
  tokens: 14718
  tasks: 3
  commits: 4

plan_head_before: 8d8338826be1dce6ffc964e1b1332e8f30cc666a
plan_head_after: aff0025e45b575638313c2a1362f43b45d99515f

tech-stack:
  added: []
  patterns:
    - Pure resolver with injected clock (OPEN_START epoch marker for open starts)
    - Quantity check before any price read
    - Outbox-backed price.changed drained via relay.tick in e2e

key-files:
  created:
    - plugins/pricing/src/resolve.ts
    - plugins/pricing/src/quantity.ts
    - plugins/pricing/test/resolve.test.ts
    - plugins/pricing/test/quantity.test.ts
    - packages/runtime/test/e2e/pricing.e2e.test.mjs
    - docs/plugins/pricing.md
  modified:
    - plugins/pricing/plugin.json
    - plugins/pricing/src/index.ts
    - docs/start-here.md
    - docs/plugins/catalog.md

key-decisions:
  - "PUT /prices upserts on the full unique key (amount, ends_at, includes_tax) so existing checkout flows can change a listed price"
  - "Open starts_at stored as 1970-01-01T00:00:00.000Z; market and customer_group store empty string for any"
  - "price_lines takes market, customer_group and now only from service callers"

patterns-established:
  - "Pricing pure modules (resolve.ts, quantity.ts) mirror tax-manual match.ts"
  - "E2e drains outbox with relay.tick after price writes before asserting catalog filters"

requirements-completed: [CDM-03, PRD-08]

coverage:
  - id: D1
    description: Deterministic price resolution by group, market, tier, window and id
    requirement: CDM-03
    verification:
      - kind: unit
        ref: plugins/pricing/test/resolve.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Variant quantity rules enforced in price_lines with named failures
    requirement: PRD-08
    verification:
      - kind: unit
        ref: plugins/pricing/test/quantity.test.ts
        status: pass
    human_judgment: false
  - id: D3
    description: price.changed emitted on write and delete; catalog filters see it through checkout e2e
    requirement: CDM-03
    verification:
      - kind: unit
        ref: plugins/pricing/test/quantity.test.ts#each price write and delete emits one price.changed
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/pricing.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Docs page for resolution order, markers, quantity formula and event
    verification:
      - kind: other
        ref: docs/plugins/pricing.md
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 06: Pricing table and quantity rules Summary

**Full price table with a pure resolver, variant quantity rules, price.changed, PostgreSQL e2e and docs.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-06T00:13:40Z
- **Completed:** 2026-12-06T00:19:00Z
- **Tasks:** 3
- **Files modified:** 10

## Accomplishments

- Replaced the tracer unique key with the full price-table key; pickPrice chooses group, then market, then highest min_quantity, then latest starts_at, then lowest id
- Quantity rules (min/max/increment) fail price_lines before any lookup; every price write/delete emits price.changed
- PostgreSQL e2e proves tiered checkout prices, refused quantity leaving stock unchanged, and catalog filters after outbox drain

## Task Commits

1. **Task 1: Full price table and pure resolver** - `33cc7fe` (feat)
2. **Task 2: Quantity rules and price.changed** - `a17b200` (feat)
3. **Rule 1 fix: upsert on unique key** - `39745cd` (fix)
4. **Task 3: PostgreSQL proof and docs** - `aff0025` (test)

**Plan metadata:** skipped (commit_docs disabled)

## Files Created/Modified

- `plugins/pricing/src/resolve.ts` — pure pickPrice / window helpers
- `plugins/pricing/src/quantity.ts` — checkQuantity / checkRuleShape
- `plugins/pricing/src/index.ts` — routes, services, emits
- `plugins/pricing/plugin.json` — tables, routes, events:emit
- `plugins/pricing/test/resolve.test.ts`, `quantity.test.ts`
- `packages/runtime/test/e2e/pricing.e2e.test.mjs`
- `docs/plugins/pricing.md`, `docs/start-here.md`, `docs/plugins/catalog.md`

## Decisions Made

- PUT upserts amount/ends_at/includes_tax on the full unique key (insert-only broke checkout price updates)
- Epoch marker for open starts_at; empty string for any market/group; ends_at nullable and out of the key
- Service-only market/group/now for resolution (threat T-5-18)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] PUT insert-only broke checkout price updates**
- **Found during:** Task 3 (checkout e2e expected amount change from 1999 to 2500)
- **Issue:** Plan acceptance described duplicate-key conflict; insert-only PUT made a second PUT with the same key fail checkout's price update path
- **Fix:** Upsert via insert_if_absent; unique key still separates tiers/windows; tests assert three coexisting rows and same-key amount update
- **Files modified:** `plugins/pricing/src/index.ts`, `plugins/pricing/test/resolve.test.ts`
- **Commit:** `39745cd`

## TDD Gate Compliance

Plan type is `execute` with per-task `tdd="true"`. Behavior tests were written and run green with implementation; formal RED evidence classifier was not required (`tdd_mode` false from init).

## Threat Flags

None beyond the plan register. Mitigations present: parseMinor on amounts; price_lines ignores route-body group/market for resolution (service-only).

## Known Stubs

None.

## Issues Encountered

- Root `npm run lint` failed while a local VitePress cache existed under `docs/.vitepress/cache/` (gitignored); removed the cache directory. Pre-existing; not committed.

## Next Phase Ready

Wave 9 siblings 05-07 and 05-09 remain incomplete; pricing/CDM-03/PRD-08 delivered.

## Self-Check: PASSED

- FOUND: plugins/pricing/src/resolve.ts
- FOUND: plugins/pricing/src/quantity.ts
- FOUND: packages/runtime/test/e2e/pricing.e2e.test.mjs
- FOUND: docs/plugins/pricing.md
- FOUND: 33cc7fe, a17b200, 39745cd, aff0025 ancestors of HEAD
