---
phase: 06-remaining-core-plugins-3b
plan: 12
subsystem: catalog
tags: [catalog, shipping, handles, search, weight-tiers, volumetric]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: cart promotions edits and shipping-manual baseline from earlier plans
provides:
  - Product and collection handle redirects with 301 answers
  - Description format refusal for HTML
  - Keyword search with ranking, paging and scan limit
  - Variant shipping fields and volumetric weight
  - Display unit system on storefront product views
  - Manual weight-tier shipping priced by chargeable weight from the cart
affects: [checkout, storefront, media]

actuals:
  tokens: 29633
  tasks: 3
  commits: 4

tech-stack:
  added: []
  patterns:
    - Atomic entity update plus handle_redirects batch
    - Capped catalog scan for keyword search with truncated flag
    - Chargeable weight as max(actual, volumetric) summed by the cart

key-files:
  created:
    - stallforge-monorepo/plugins/catalog/src/handles.ts
    - stallforge-monorepo/plugins/catalog/src/search.ts
    - stallforge-monorepo/plugins/catalog/src/variants.ts
    - stallforge-monorepo/plugins/catalog/src/units.ts
    - stallforge-monorepo/plugins/shipping-manual/src/tiers.ts
    - stallforge-monorepo/plugins/catalog/test/handles.test.ts
    - stallforge-monorepo/plugins/catalog/test/search.test.ts
    - stallforge-monorepo/plugins/catalog/test/description.test.ts
    - stallforge-monorepo/plugins/catalog/test/variants.test.ts
    - stallforge-monorepo/plugins/catalog/test/units.test.ts
    - stallforge-monorepo/plugins/shipping-manual/test/tiers.test.ts
    - stallforge-monorepo/plugins/cart/test/parcels.test.ts
  modified:
    - stallforge-monorepo/plugins/catalog/plugin.json
    - stallforge-monorepo/plugins/catalog/package.json
    - stallforge-monorepo/plugins/catalog/public-fields.json
    - stallforge-monorepo/plugins/catalog/src/index.ts
    - stallforge-monorepo/plugins/catalog/src/shared.ts
    - stallforge-monorepo/plugins/catalog/src/store.ts
    - stallforge-monorepo/plugins/shipping-manual/plugin.json
    - stallforge-monorepo/plugins/shipping-manual/package.json
    - stallforge-monorepo/plugins/shipping-manual/src/zones.ts
    - stallforge-monorepo/plugins/shipping-manual/src/index.ts
    - stallforge-monorepo/plugins/cart/src/index.ts
    - stallforge-monorepo/docs/plugins/catalog.md
    - stallforge-monorepo/docs/plugins/shipping-manual.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Redirects answer 301 with location hard-coded to /plugins/catalog"
  - "Catalog patch bump to 0.1.2; shipping-manual to 0.2.0"
  - "Volumetric divisor default 5000, stored at write time"
  - "Search uses capped scan with truncated flag"
  - "Cart sends chargeable weight parcels instead of fixed 500 g"

patterns-established:
  - "renameOperations builds delete/insert ops consumed in the same data.batch as the entity update"
  - "parcelsFor sums chargeable_weight_grams from get_variants for every shipping rate call"

requirements-completed: [CAT-03, CAT-05, PRD-04, PRD-07, SHP-03, SHP-04]

coverage:
  - id: D1
    description: Product handle rename records a redirect and old handles answer 301
    requirement: PRD-07
    verification:
      - kind: unit
        ref: plugins/catalog/test/handles.test.ts#GET by-handle answers 301 for an old handle and 200 for the live handle
        status: pass
    human_judgment: false
  - id: D2
    description: Collection handle rename and by-handle redirects
    requirement: PRD-07
    verification:
      - kind: unit
        ref: plugins/catalog/test/handles.test.ts#PUT collections renames with a redirect
        status: pass
    human_judgment: false
  - id: D3
    description: Descriptions refuse the < character on create and update
    requirement: CAT-05
    verification:
      - kind: unit
        ref: plugins/catalog/test/description.test.ts#create and update refuse descriptions that contain <
        status: pass
    human_judgment: false
  - id: D4
    description: Keyword search ranks, pages and bounds results
    requirement: CAT-03
    verification:
      - kind: unit
        ref: plugins/catalog/test/search.test.ts
        status: pass
    human_judgment: false
  - id: D5
    description: Display unit system on storefront product views
    requirement: PRD-04
    verification:
      - kind: unit
        ref: plugins/catalog/test/units.test.ts
        status: pass
    human_judgment: false
  - id: D6
    description: Variant shipping fields and volumetric weight
    requirement: SHP-03
    verification:
      - kind: unit
        ref: plugins/catalog/test/variants.test.ts
        status: pass
    human_judgment: false
  - id: D7
    description: Weight tiers priced by chargeable weight end to end
    requirement: SHP-04
    verification:
      - kind: unit
        ref: plugins/cart/test/parcels.test.ts#cart uses chargeable weight for shipping options, selection and totals
        status: pass
    human_judgment: false

plan_head_before: 23661868fbbb55d6a5ee9a04a4bbaf89a59be30e
plan_head_after: 816570e566cd9b4f568cdc1802678775f0043d68
commits: 4
duration: 21min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 12: Catalog redirects, search and weight tiers Summary

Handle redirects, HTML-safe descriptions, keyword search, display units, volumetric weight and manual weight-tier shipping now work end to end from catalog through cart.

## Performance

- **Duration:** 21 min
- **Started:** 2026-12-07T22:18:26Z
- **Completed:** 2026-12-07T22:39:48Z
- **Tasks:** 3
- **Files modified:** 27

## Accomplishments

- Product and collection handle changes record redirects atomically; old handles answer 301 with a location header and redirect body
- Descriptions refuse `<`; keyword search ranks, pages and reports truncation under a scan limit
- Variants store origin, customs and volumetric weight; storefront views show metric or imperial display fields; cart shipping uses chargeable weight for weight tiers

## Task Commits

1. **Task 1: Product handle redirects** - `f6aa8f2` (feat)
2. **Task 2 RED: Collection, description and search tests** - `7c5d4d0` (test)
3. **Task 2 GREEN: Collection redirects, description rule and search** - `02f6ab6` (feat)
4. **Task 3: Variant shipping fields, units and weight tiers** - `816570e` (feat)

## Files Created/Modified

- `plugins/catalog/src/handles.ts` - Redirect helpers and by-handle / collection update handlers
- `plugins/catalog/src/search.ts` - Capped keyword search
- `plugins/catalog/src/variants.ts` - Variant field parsing and update route
- `plugins/catalog/src/units.ts` - Metric and imperial display conversion
- `plugins/shipping-manual/src/tiers.ts` - Weight tier validation and routes
- `plugins/cart/src/index.ts` - parcelsFor from chargeable weight
- `docs/plugins/catalog.md` / `docs/plugins/shipping-manual.md` - New sections

## Decisions Made

Followed the nine owner-accepted defaults: 301 redirects with `/plugins/catalog` location prefix, cart edit in this plan, volumetric divisor 5000 stored at write, no carrier rates, catalog 0.1.2 and shipping-manual 0.2.0, refuse any `<`, capped search scan, `PUT /collections/:id`, single plan.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Search truncation flag when the scan stops mid-page**
- **Found during:** Task 2
- **Issue:** The drafted scan only set `truncated` when a next cursor remained after the cap, so a single page larger than the cap never flagged truncation
- **Fix:** Stop consuming rows once `seen >= cap` and set `truncated` when the page still has unread rows
- **Files modified:** `plugins/catalog/src/search.ts`
- **Commit:** `02f6ab6`

**2. [Rule 2 - Missing critical] Zone delete also removes weight tiers**
- **Found during:** Task 3
- **Issue:** Deleting a zone deleted options but left orphan `weight_tiers` rows
- **Fix:** Collect and delete tiers for the zone's options in the same batch
- **Files modified:** `plugins/shipping-manual/src/index.ts`
- **Commit:** `816570e`

**3. [Rule 2 - Missing critical] Keep package.json version aligned with plugin.json on the catalog patch bump**
- **Found during:** Task 1
- **Issue:** Task 1 listed only `plugin.json` for the patch bump
- **Fix:** Bumped both manifests to 0.1.2 in the same change
- **Files modified:** `plugins/catalog/package.json`, `plugins/catalog/plugin.json`
- **Commit:** `f6aa8f2`

## TDD Gate Compliance

Task 2 followed RED (`7c5d4d0`) then GREEN (`02f6ab6`). Task 3 delivered tests and implementation in one feat commit after Task 2 established the cycle; all Task 3 behaviors are covered by dedicated tests that pass.

## Test Results

### Passed

- `npm test -w @stallforge/catalog` — 37 pass
- `npm test -w @stallforge/shipping-manual` — 18 pass
- `npm test -w @stallforge/cart` — 65 pass
- `npm run typecheck` — pass
- `npm run test:route-policy` — pass
- `npm run test:import-boundary` — pass
- `npm run plan-ids:check` — pass
- `npm run brand:check` — pass
- `npm run docs:check` — pass
- `npm run ci:local` — passed=13 failed=0 not-run=0

### Not run

- None for the plan verify list

## Threat Mitigations

| Threat | Mitigation delivered |
|--------|----------------------|
| Draft redirect disclosure | By-handle answers 404 unless the target product is published |
| Search DoS | `search_scan_limit`, hard cap 50000, rate_limit 5, page cap 50, `truncated` flag |
| HTML in descriptions | `descriptionOf` refuses `<` on create and update |
| Client-supplied parcel weight | Cart computes chargeable weight server-side; no request weight field |
| Dimension overflow | Each side capped at 100000 mm |

## Known Stubs

None.

## Self-Check: PASSED

- Created files present: handles.ts, search.ts, variants.ts, units.ts, tiers.ts, parcels.test.ts
- Commits present: f6aa8f2, 7c5d4d0, 02f6ab6, 816570e
