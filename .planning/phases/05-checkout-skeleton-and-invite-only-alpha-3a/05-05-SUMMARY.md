---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 05
subsystem: catalog
tags: [catalog, products, variants, filters, sorts, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: thin catalog plugin, bootCommerce, pricing and inventory plugins
provides:
  - Full alpha catalog fields and the four defined entities
  - Indexed filter and sort planner with cursor paging
  - PostgreSQL listing e2e and catalog plugin docs
affects:
  - storefront catalog reads
  - pricing and inventory event emitters
  - later read-model invalidation

actuals:
  tokens: 22776
  tasks: 3
  commits: 3

plan_head_before: 946a40a328c65c89eae0a1e47e7040a932838761
plan_head_after: a0248a38d9cc34ff3332d544bc4479f4596d4705

tech-stack:
  added: []
  patterns:
    - Listing planner picks one indexed driver then post-filters in plugin code
    - newest sort uses UUIDv7 id descending because created_at is not indexable via the data API
    - Testkit loads multi-file plugin sources with allowRelative; published bundles stay single-file

key-files:
  created:
    - plugins/catalog/src/entities.ts
    - plugins/catalog/src/listing.ts
    - plugins/catalog/src/shared.ts
    - plugins/catalog/test/entities.test.ts
    - plugins/catalog/test/listing.test.ts
    - packages/runtime/test/e2e/catalog-listing.e2e.test.mjs
    - docs/plugins/catalog.md
  modified:
    - plugins/catalog/plugin.json
    - plugins/catalog/src/index.ts
    - plugins/catalog/test/catalog.test.ts
    - packages/plugin-sdk/src/loader.mjs
    - packages/plugin-sdk/src/conformance/testkit-adapter.mjs
    - packages/runtime/test/e2e/catalog-thin.e2e.test.mjs
    - docs/start-here.md

key-decisions:
  - "Product status values are draft, published and archived"
  - "newest sort orders by product id descending (UUIDv7); created_at cannot be indexed through the data API"
  - "Money ordering uses the money column type; no extra integer sort column was required"
  - "Price and stock denormalization is driven by calling onPriceChanged and onStockChanged until emitters exist"

patterns-established:
  - "Catalog splits entities and listing modules; testkit allowRelative loads sibling sources"
  - "Event handlers register with ctx.sdk.events.on during activate"
  - "Catalog depends on pricing via plugins:call for price recomputation"

requirements-completed: [COR-01, PRD-01, PRD-03, CAT-01, CAT-02, CAT-04]

coverage:
  - id: D1
    description: Products and variants store every alpha field; categories collections tags and product types CRUD with links
    requirement: PRD-01
    verification:
      - kind: unit
        ref: npm test -w @stallforge/catalog
        status: pass
    human_judgment: false
  - id: D2
    description: List API filters by category collection tag option availability and price, sorts three ways, caps pages at 100
    requirement: CAT-01
    verification:
      - kind: unit
        ref: plugins/catalog/test/listing.test.ts
        status: pass
    human_judgment: false
  - id: D3
    description: PostgreSQL listing e2e covers filters sorts cursor paging and second-store isolation
    requirement: CAT-02
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/catalog-listing.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Catalog plugin docs page documents entities units filters sorts and events
    requirement: CAT-04
    verification:
      - kind: other
        ref: docs/plugins/catalog.md
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 05: Full alpha catalog Summary

**Catalog widened from the thin tracer to full product fields, four defined entities, and an indexed filter/sort list API proven on PostgreSQL.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-05T23:27:31Z
- **Completed:** 2026-12-05T23:32:15Z
- **Tasks:** 3
- **Files modified:** 14

## Accomplishments

- Extended products and variants with description, images, options, shipping flag and integer grams/mm dimensions
- Added categories, collections, tags and product types with link and option-value batch routes
- Implemented listing planner with closed query allow-list, page cap 100, cursor paging and numeric price sorts
- Proved filters and sorts on PostgreSQL 18 with second-store isolation; documented the plugin page

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Full product and variant fields and the four defined entities** - `0b131e5` (feat)
2. **Task 2: Filter and sort planner with cursor paging** - `5f5b2ed` (feat)
3. **Task 3: PostgreSQL listing test and the catalog docs page** - `a0248a3` (docs)

## Decisions Made

- Status enum is `draft` | `published` | `archived` (thin e2e updated off `active`)
- `newest` sorts by id descending because host `created_at` is not declarable as an indexed data-API column
- Reference-store money comparison is numeric (BigInt); no extra integer sort column needed
- Until pricing/inventory emit `price.changed` / `stock.changed`, e2e calls the catalog handlers directly

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Testkit refused relative imports for multi-file catalog sources**
- **Found during:** Task 1
- **Issue:** Bundle scan refuses `./entities.ts` and sibling imports; plan requires split modules
- **Fix:** `loadPlugin({ allowRelative })` plus testkit passes `allowRelative: true`; production/e2e still ships a single bundled file
- **Files modified:** `packages/plugin-sdk/src/loader.mjs`, `packages/plugin-sdk/src/conformance/testkit-adapter.mjs`
- **Commit:** `0b131e5`

**2. [Rule 3 - Blocking] `created_at` cannot be indexed for newest sort**
- **Found during:** Task 1/2
- **Issue:** Manifest validation rejects indexes on reserved host columns
- **Fix:** `newest` orders by product id descending (UUIDv7 time order)
- **Files modified:** `plugins/catalog/src/listing.ts`, `docs/plugins/catalog.md`
- **Commit:** `5f5b2ed`

## Threat Flags

None beyond the plan register. Filter/sort/cursor parsing stays on a closed allow-list (T-5-15); page cap 100 remains (T-5-16).

## Known Stubs

None. Price/stock event *emitters* are intentionally absent (next plans); handlers exist and are driven directly in tests.

## Verification Results

| Command | Result |
| --- | --- |
| `npm test -w @stallforge/catalog` | pass (12 tests) |
| `npm run typecheck -w @stallforge/catalog` | pass |
| `npm run lint` | pass |
| `node --test packages/runtime/test/e2e/catalog-listing.e2e.test.mjs` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| `npm run test:import-boundary` | pass |
| Full `npm test` / hosted CI | NOT RUN |

## Self-Check: PASSED

- `plugins/catalog/src/listing.ts` FOUND
- `docs/plugins/catalog.md` FOUND
- `packages/runtime/test/e2e/catalog-listing.e2e.test.mjs` FOUND
- Commits `0b131e5`, `5f5b2ed`, `a0248a3` FOUND as ancestors of HEAD
