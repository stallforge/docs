---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 08
subsystem: tax
tags: [tax, rate-table, includes-tax, cart, pricing, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: cart snapshot, pricing plugin, tax-manual stub, commerce boot, checkout e2e
provides:
  - Manual rate-table tax matcher (country, region, class, window, priority)
  - Tax class admin routes and shipping_tax_class setting
  - includes_tax on prices with keep_gross inclusive math
  - tax_lines carried through cart snapshot into orders
  - PostgreSQL tax e2e and docs/plugins/tax-manual.md
affects: [checkout totals, order line tax storage, shipping tax class setting]

actuals:
  tokens: 23483
  tasks: 3
  commits: 13

tech-stack:
  added: []
  patterns:
    - Pure matcher over listed rate rows; host filters on country/active only
    - Seed tax_classes.standard on first data use (Postgres activate-before-declare)
    - Inclusive tax: roundDiv(gross * rate, 10000 + rate), net = gross - tax

key-files:
  created:
    - plugins/tax-manual/src/match.ts
    - plugins/tax-manual/test/match.test.ts
    - packages/runtime/test/e2e/tax.e2e.test.mjs
    - docs/plugins/tax-manual.md
  modified:
    - plugins/tax-manual/plugin.json
    - plugins/tax-manual/src/index.ts
    - plugins/tax-manual/test/tax-manual.test.ts
    - plugins/pricing/plugin.json
    - plugins/pricing/src/index.ts
    - plugins/pricing/test/pricing.test.ts
    - plugins/cart/src/index.ts
    - plugins/cart/test/cart.test.ts
    - packages/plugin-sdk/src/slot-suite.mjs
    - packages/plugin-sdk/types/conformance.d.ts
    - packages/plugin-sdk/types/slot-suites.d.ts
    - docs/slots/tax.md
    - docs/start-here.md

key-decisions:
  - "Seed standard tax class on first rate/class/calculate use, not activate, because Postgres declares plugin tables after activate"
  - "Shipping tax class remains the plugin setting; per-option class stays in shipping only"
  - "Inclusive prices keep_gross: round tax, net is the remainder"

patterns-established:
  - "Slot suite allowRelative for multi-file core plugin sources"
  - "Catalog e2e defaults use published, never active"

requirements-completed: [COR-07, TAX-01, TAX-02, TAX-03, CDM-04]

coverage:
  - id: D1
    description: Rate table matcher by country, region, class, window and priority with zero tax when nothing matches
    requirement: TAX-01
    verification:
      - kind: unit
        ref: plugins/tax-manual/test/match.test.ts
        status: pass
      - kind: unit
        ref: plugins/tax-manual/test/tax-manual.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Extendable tax classes with standard seeded and protected; rate admin routes
    requirement: TAX-02
    verification:
      - kind: unit
        ref: plugins/tax-manual/test/tax-manual.test.ts#tax classes
        status: pass
    human_judgment: false
  - id: D3
    description: includes_tax price flag and keep_gross inclusive cart math with tax_lines on the snapshot
    requirement: TAX-03
    verification:
      - kind: unit
        ref: plugins/pricing/test/pricing.test.ts
        status: pass
      - kind: unit
        ref: plugins/cart/test/cart.test.ts
        status: pass
    human_judgment: false
  - id: D4
    description: Order lines store tax facts through PostgreSQL checkout
    requirement: CDM-04
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/tax.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D5
    description: Built-in tax provider is the manual rate table (core plugin)
    requirement: COR-07
    verification:
      - kind: other
        ref: docs/plugins/tax-manual.md
        status: pass
    human_judgment: false

plan_head_before: a0248a38d9cc34ff3332d544bc4479f4596d4705
plan_head_after: bed1dd76af1eac48b2bd4ec60b1021c2d4a5549f
commits: 13
duration: 90min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 08: Manual tax rate table Summary

**Manual tax rates match by place and class, inclusive prices keep the listed total, and order lines store the tax facts through a PostgreSQL checkout.**

## Performance

- **Duration:** ~90 min
- **Started:** 2026-12-05T23:05:00Z (approx)
- **Completed:** 2026-12-05T23:59:00Z (approx)
- **Tasks:** 3
- **Files modified:** 24 (measured in monorepo diff)

## Accomplishments

- Pure rate matcher with priority, region preference, validity windows and zero-tax no-match
- `includes_tax` on prices; cart snapshot keeps full tax lines and keep_gross inclusive math
- PostgreSQL e2e covers regional/reduced rules, no-rule zero and inclusive total; docs page states shipping tax class limit

## Task Commits

Each task was committed atomically (monorepo `active-dev`):

1. **Task 1: Rate table, tax classes and the matcher** - `3d8e668` (feat)
2. **Task 2: Includes-tax price flag and tax lines in the cart snapshot** - `d609b22`, `44c9df7`, `6a2138a`, `75f8bcc` (feat/fix)
3. **Task 3: PostgreSQL proof through checkout and the docs page** - `b9e08d9`, `8194dbd`, `825529d` (fix/test/docs)

**Follow-on verify fixes:** `2568e85`, `095b1e2`, `5056cb4`, `ff8bb05`, `bed1dd7`

## Files Created/Modified

- `plugins/tax-manual/src/match.ts` - pure rule picker and tax calculation
- `plugins/tax-manual/src/index.ts` - calculate/record handlers and rate/class admin routes
- `plugins/pricing/**` - `includes_tax` column and price_lines output
- `plugins/cart/**` - applyTax, inclusive split, optional ship-to region, snapshot tax_lines
- `packages/runtime/test/e2e/tax.e2e.test.mjs` - PostgreSQL proof
- `docs/plugins/tax-manual.md` - operator-facing plugin page

## Decisions Made

- Seed `standard` on first data use so Postgres activate does not refuse missing tables
- Slot suite `allowRelative` for multi-file core plugin sources under test
- Keep shipping tax class as the plugin setting documented as a known contract limit

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Seed standard class after tables exist**
- **Found during:** Task 3 (PostgreSQL e2e)
- **Issue:** `activate` + `insert_if_absent` refused the plugin on Postgres because tables were not declared yet
- **Fix:** Empty activate; `ensureStandardClass` on first calculate/rate/class handler
- **Files modified:** `plugins/tax-manual/src/index.ts`
- **Commit:** `b9e08d9`

**2. [Rule 2 - Correctness] Type webhook delivery on TestkitHost**
- **Found during:** Plan verify (typecheck)
- **Issue:** `TestkitHost` omitted `deliverWebhook`; payment-manual typecheck failed
- **Fix:** Declare `deliverWebhook` on the testkit host interface
- **Files modified:** `packages/plugin-sdk/types/conformance.d.ts`
- **Commit:** `2568e85`

**3. [Rule 3 - Blocking] Catalog status and handle fixes for green verify**
- **Found during:** Plan verify (`npm test` / `test:e2e` with PostgreSQL)
- **Issue:** Checkout/seam e2e set `default_status` to invalid `active`; orders saga handles contained underscores; payment surface hashes drifted
- **Fix:** Use `published`; sanitize handles; refresh surface hashes
- **Files modified:** e2e checkout/seam, orders checkout test, contracts public-surface / payment spec
- **Commits:** `095b1e2`, `5056cb4`, `ff8bb05`, `bed1dd7`

**4. [Rule 2 - Correctness] Cart ship-to region and Plain typing**
- **Found during:** Task 2
- **Issue:** Matcher needs optional region; TypeScript required Plain typing for ship-to
- **Fix:** Accept optional region on ship-to; type as Plain
- **Commits:** `6a2138a`, `75f8bcc`

## Verification Results

| Command | Result |
|---------|--------|
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` | pass (without PG env for unit stage) |
| `npm run test:e2e` | pass (with `PG_TEST_URL` + `PG_PLUGIN_BUNDLE`) |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| Hosted CI | NOT RUN |

## Known Stubs

None.

## Self-Check: PASSED

- `plugins/tax-manual/src/match.ts` FOUND
- `docs/plugins/tax-manual.md` FOUND
- `packages/runtime/test/e2e/tax.e2e.test.mjs` FOUND
- Commits `3d8e668`..`bed1dd7` are ancestors of HEAD
