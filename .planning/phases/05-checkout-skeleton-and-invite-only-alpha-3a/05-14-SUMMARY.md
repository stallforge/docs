---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 14
subsystem: api
tags: [cache, response-cache, publishable, catalog, shipping, postgres, ttl]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: publishable gate, public catalog routes, commerce boot, shipping zones
provides:
  - manifest route cache key (ttl_seconds, invalidated_by)
  - in-process response cache with event invalidation and single-flight
  - catalog.changed and shipping.zones.changed emissions
  - public category, collection and regions store routes
  - PostgreSQL read-model e2e and caching docs page
affects: [storefront, media embed, admin]

actuals:
  tokens: 41200
  tasks: 3
  commits: 6

plan_head_before: a5b061d7afb37f5a48554829cbdb7d8fbd9e6213
plan_head_after: c69e40de3d0be27f23e44e61d48782f5d0493f73

tech-stack:
  added: []
  patterns:
    - publishable GET routes declare cache with required TTL and invalidated_by events
    - response cache keys always include tenant and store; Authorization and Cookie bypass
    - host events.watch feeds the response cache; sharedCache.clear publishes multi-process invalidation

key-files:
  created:
    - packages/contracts/rfc/0007-route-response-cache.md
    - packages/contracts/test/manifest-cache.test.mjs
    - packages/runtime/src/http/response-cache.mjs
    - packages/runtime/test/http/response-cache.test.mjs
    - packages/runtime/test/e2e/read-model.e2e.test.mjs
    - plugins/shipping-manual/public-fields.json
    - docs/caching.md
    - .changeset/route-response-cache.md
  modified:
    - packages/contracts/schemas/plugin-manifest.schema.json
    - packages/contracts/types/manifest.d.ts
    - packages/contracts/src/manifest/validate.mjs
    - packages/runtime/src/loader/routes.mjs
    - packages/runtime/src/kernel/services.mjs
    - packages/runtime/src/host/events.mjs
    - packages/runtime/tools/check-routes.mjs
    - plugins/catalog/plugin.json
    - plugins/catalog/src/index.ts
    - plugins/catalog/src/entities.ts
    - plugins/catalog/src/store.ts
    - plugins/shipping-manual/plugin.json
    - plugins/shipping-manual/src/index.ts
    - docs/api.md

key-decisions:
  - "Region means distinct country codes from active shipping zones; no separate region entity"
  - "Field filter and response cache sit inside the publishable gate so tenant/store are known"
  - "events.watch notifies the response cache on emit so outbox-queued events still invalidate immediately"

patterns-established:
  - "Cacheable storefront GETs declare cache in plugin.json; cart checkout and lookup never do"
  - "Mutations emit a narrow changed event with kind and id after the write succeeds"

requirements-completed: [PRF-03]

coverage:
  - id: D1
    description: Manifest cache declaration validated; non-publishable non-GET and embed refused
    requirement: PRF-03
    verification:
      - kind: unit
        ref: packages/contracts/test/manifest-cache.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Response cache key shape, credential bypass, TTL, store-scoped invalidation and single-flight
    requirement: PRF-03
    verification:
      - kind: unit
        ref: packages/runtime/test/http/response-cache.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Catalog and shipping mutations emit change events; public category collection and regions routes with cache
    requirement: PRF-03
    verification:
      - kind: unit
        ref: plugins/catalog/test/catalog.test.ts#successful catalog writes emit one catalog.changed
        status: pass
      - kind: unit
        ref: plugins/shipping-manual/test/shipping-manual.test.ts#zone and option writes emit shipping.zones.changed
        status: pass
    human_judgment: false
  - id: D4
    description: PostgreSQL read-model proof of hit miss TTL store separation and fresh checkout price
    requirement: PRF-03
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/read-model.e2e.test.mjs#read model
        status: pass
    human_judgment: false

duration: 7min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 14: Storefront read-model cache Summary

**In-process response cache for public catalog, category and region GETs with required TTL and event invalidation, proven on PostgreSQL.**

## Performance

- **Duration:** ~7 min
- **Started:** 2026-12-06T02:26:48Z
- **Completed:** 2026-12-06T02:33:30Z
- **Tasks:** 3
- **Files modified:** 33

## Accomplishments

- Manifest `cache` key with validator rules; runtime `createResponseCache` over the shared in-process cache
- Catalog emits `catalog.changed`; shipping emits `shipping.zones.changed`; public category, collection and regions routes declare cache
- PostgreSQL e2e proves hit/miss, invalidation, TTL, store separation and checkout using the live price

## Task Commits

Each task was committed atomically in the monorepo (`active-dev`):

1. **Task 1 (RFC):** `4a45b99` — docs(contracts): add the route response cache proposal
2. **Task 1 (runtime):** `9490b3d` — feat(runtime): cache public reads with event invalidation
3. **Task 2 (catalog):** `8ce72b2` — feat(catalog): announce catalog changes and add public category routes
4. **Task 2 (shipping):** `1dcd648` — feat(shipping-manual): announce zone changes and public regions
5. **Task 3 (e2e):** `1c7d540` — test(runtime): prove the read model on postgres
6. **Task 3 (docs):** `c69e40d` — docs: add the caching page

## Files Created/Modified

- `packages/runtime/src/http/response-cache.mjs` — response cache with keying, TTL, single-flight, event clear
- `plugins/catalog` / `plugins/shipping-manual` — emits, store routes, cache declarations
- `docs/caching.md` — operator-facing cache page
- `packages/runtime/test/e2e/read-model.e2e.test.mjs` — PostgreSQL proof

## Decisions Made

- Region = distinct countries from active shipping zones (Intl display names); no region entity
- Cache and field filter wrap inside the publishable gate
- `events.watch` invalidates on emit (including when the outbox queues delivery)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Host event watch hook**
- **Found during:** Task 1
- **Issue:** Plan listed services/routes but not `events.mjs`; without a runtime watch, emit could not clear the cache when outbox is armed
- **Fix:** Added `events.watch` and wired it from `services.bindEvents`
- **Files modified:** `packages/runtime/src/host/events.mjs`, `packages/runtime/src/kernel/services.mjs`
- **Committed in:** `9490b3d`

**2. [Rule 3 - Blocking] Controllable clock for TTL e2e**
- **Found during:** Task 3
- **Issue:** Product TTL is 60s; waiting wall-clock would be too slow
- **Fix:** Optional `clock` on `bootCommerce` forwarded into `createKernel`
- **Files modified:** `packages/runtime/test/setup/commerce.mjs`
- **Committed in:** `1c7d540`

**Total deviations:** 2 auto-fixed (1 Rule 2, 1 Rule 3)
**Impact on plan:** Necessary for invalidation and TTL proof; no scope creep.

## Issues Encountered

None beyond the deviations above. Hosted CI was NOT RUN.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

PRF-03 delivered. Wave 17 plans 05-15 and 05-16 can proceed on the same tree.

## Self-Check: PASSED

- `packages/runtime/src/http/response-cache.mjs` FOUND
- `docs/caching.md` FOUND
- `05-14-SUMMARY.md` FOUND
- Commits `4a45b99`…`c69e40d` are ancestors of HEAD

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Completed: 2026-12-06*
