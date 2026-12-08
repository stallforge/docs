---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 32
subsystem: api
tags: [publishable, public-api, allow-list, guest-lookup, catalog, cart, checkout, postgres]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: publishable gate, keys, rate limits, commerce boot, checkout saga, customers match_email
provides:
  - publishable catalog, cart, checkout and guest lookup store routes with response allow-lists
  - guest order lookup with latency floor and uniform 404
  - PostgreSQL browser-style public API e2e with second-store isolation
  - finished public API docs page
  - publishable request scope binding and one OPTIONS route per shared path
affects: [storefront, caching, media embed]

actuals:
  tokens: 21858
  tasks: 3
  commits: 9

plan_head_before: ad0d647053267ea45e7780c956d6dd91050af256
plan_head_after: a5b061d7afb37f5a48554829cbdb7d8fbd9e6213

tech-stack:
  added: []
  patterns:
    - publishable store routes share one public-fields.json per response shape
    - createScopeResolver.run binds tenant/store via AsyncLocalStorage for the request
    - buildRoutes emits one OPTIONS preflight per path with method/routeKey pairs
    - writeBundle copies public_fields files from the plugin source into the bundle

key-files:
  created:
    - plugins/catalog/public-fields.json
    - plugins/cart/public-fields.json
    - plugins/orders/public-fields.json
    - plugins/orders/src/lookup.ts
    - plugins/orders/test/lookup.test.ts
    - packages/runtime/test/e2e/public-api.e2e.test.mjs
  modified:
    - plugins/catalog/plugin.json
    - plugins/catalog/src/index.ts
    - plugins/catalog/src/store.ts
    - plugins/cart/plugin.json
    - plugins/cart/src/index.ts
    - plugins/orders/plugin.json
    - plugins/orders/src/index.ts
    - plugins/orders/src/checkout.ts
    - packages/runtime/src/loader/routes.mjs
    - packages/runtime/src/http/publishable.mjs
    - packages/runtime/src/tenancy/default-scope.mjs
    - packages/runtime/src/kernel/assemble.mjs
    - packages/runtime/src/kernel/loader-adapter.mjs
    - packages/cli/src/lib/bundle.mjs
    - packages/cli/src/commands/publish.mjs
    - scripts/lib/core-plugins.mjs
    - plugins/database-postgres/tools/build.mjs
    - docs/api.md

key-decisions:
  - "Publishable handlers run under bindScope so data calls use the key's store, not the default resolver store"
  - "Shared publishable paths emit one OPTIONS route that admits any allowed method's route key"
  - "Bundles must copy public_fields files or install-time allow-list loads fail"

patterns-established:
  - "Storefront routes live under /store/… with policy publishable and a sibling allow-list file"
  - "Guest lookup reuses the checkout order view shape and the orders public-fields.json"

requirements-completed: [COR-12, CUS-09]

coverage:
  - id: D1
    description: Public catalog, cart and checkout routes return only allow-listed fields
    requirement: COR-12
    verification:
      - kind: unit
        ref: plugins/catalog test store product routes return only published fields
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/public-api.e2e.test.mjs#public API browser storefront flow
        status: pass
    human_judgment: false
  - id: D2
    description: Guest finds an order by number and email with uniform 404 and latency floor
    requirement: CUS-09
    verification:
      - kind: unit
        ref: plugins/orders/test/lookup.test.ts
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/public-api.e2e.test.mjs#lookup after checkout
        status: pass
    human_judgment: false
  - id: D3
    description: Wrong origin, missing or revoked key, and route outside allowed_routes return the same 403; second store key sees none of the first store catalog
    requirement: COR-12
    verification:
      - kind: e2e
        ref: packages/runtime/test/e2e/public-api.e2e.test.mjs#denials and second-store isolation
        status: pass
    human_judgment: false
  - id: D4
    description: docs/api.md documents store resolution, public routes and fields, guest lookup, origins, keys and limits
    verification:
      - kind: other
        ref: docs/api.md
        status: pass
    human_judgment: false

duration: 30min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 32: Public Catalog, Cart, Checkout and Guest Lookup Summary

**Publishable storefront routes with response allow-lists, guest order lookup, PostgreSQL browser e2e and a finished public API page.**

## Performance

- **Duration:** 30 min
- **Started:** 2026-12-06T01:56:00Z
- **Completed:** 2026-12-06T02:25:30Z
- **Tasks:** 3
- **Files modified:** 32

## Accomplishments

- Store routes for catalog products, cart, checkout and guest lookup under the publishable policy with per-shape allow-list files.
- Guest lookup compares email through customers, pads to 250 ms, and returns the same body for unknown number and wrong email.
- PostgreSQL e2e walks the browser flow, uniform denials, allow-list fields and second-store isolation.
- Docs page covers resolution order, routes and fields, lookup, origins, keys and limits.

## Task Commits

1. **Task 1: Public catalog, cart and checkout routes** — `b98281e` feat(catalog), `8f81107` feat(cart), `ee9d2f9` feat(orders)
2. **Task 2: Guest order lookup** — `7232991` feat(orders)
3. **Task 3: PostgreSQL proof and docs** — `4df622e` test(runtime), `69bc5ed` docs

Supporting fixes from verification:

- `a1a9296` fix(runtime): bind publishable requests to the key store
- `ab757d3` fix(cli): copy public field allow-lists into bundles
- `a5b061d` fix(catalog): narrow the store list response for typecheck

## Files Created/Modified

- `plugins/*/public-fields.json` — response allow-lists for store routes
- `plugins/orders/src/lookup.ts` — guest lookup with latency floor
- `packages/runtime/test/e2e/public-api.e2e.test.mjs` — browser-style PostgreSQL proof
- `packages/runtime/src/loader/routes.mjs` — one OPTIONS per path
- `packages/runtime/src/http/publishable.mjs` + `tenancy/default-scope.mjs` — bindScope for key store
- `packages/cli/src/lib/bundle.mjs` — copy allow-list files into bundles
- `docs/api.md` — finished public API page

## Decisions Made

- Bind the publishable key's tenant and store for the request async chain so plugin data calls cannot leak across stores.
- Collapse OPTIONS for shared path templates so cart PUT/DELETE lines register once.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Duplicate OPTIONS for shared publishable paths**
- **Found during:** Task 3 (e2e boot)
- **Issue:** PUT and DELETE on the same cart line path each registered OPTIONS.
- **Fix:** buildRoutes collects method/routeKey pairs per path and emits one preflight.
- **Files modified:** `packages/runtime/src/loader/routes.mjs`, `packages/runtime/test/http/publishable.test.mjs`
- **Commit:** `a1a9296`

**2. [Rule 2 - Missing critical] Publishable key store not bound for data**
- **Found during:** Task 3 (second-store assertion)
- **Issue:** Admitting a second-store key still listed the default store's products.
- **Fix:** AsyncLocalStorage override on the scope resolver; gate wrap calls bindScope.
- **Files modified:** `default-scope.mjs`, `publishable.mjs`, `loader-adapter.mjs`, `assemble.mjs`
- **Commit:** `a1a9296`

**3. [Rule 3 - Blocking] Allow-list files missing from bundles**
- **Found during:** Task 3 (e2e load)
- **Issue:** writeBundle omitted public_fields files, so installed plugins could not filter.
- **Fix:** copyPublicFieldFiles in writeBundle; verifyBundle checks; callers pass sourceDir.
- **Files modified:** `packages/cli/src/lib/bundle.mjs` and callers
- **Commit:** `ab757d3`

**4. [Rule 1 - Bug] Catalog store list typecheck**
- **Found during:** plan verification typecheck
- **Issue:** `listed.body` was not narrowed from Plain.
- **Fix:** `asRecord` on the listProducts answer.
- **Commit:** `a5b061d`

## Threat Flags

None — no new trust boundary beyond the plan threat model (allow-lists and lookup enumeration already mitigated).

## Known Stubs

None.

## Verification Results

| Check | Result |
| --- | --- |
| `npm test -w @stallforge/catalog` | pass (13) |
| `npm test -w @stallforge/cart` | pass (27) |
| `npm test -w @stallforge/orders` | pass (95) |
| `npm run test:route-policy` | pass (11 publishable routes listed) |
| `npm run test:e2e` | pass (16) |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm run test:conformance-pg` (stock) | hangs after negative-control file (pre-existing event-loop leak) |
| conformance-pg with `--test-force-exit` | pass (6) |
| Full `npm test` | NOT RUN (same hang via runtime glob) |
| Hosted CI | NOT RUN |

## Self-Check: PASSED

- Found: `plugins/orders/src/lookup.ts`, `packages/runtime/test/e2e/public-api.e2e.test.mjs`, `docs/api.md`
- Found commits: `b98281e`, `8f81107`, `ee9d2f9`, `7232991`, `a1a9296`, `ab757d3`, `4df622e`, `69bc5ed`, `a5b061d` are ancestors of HEAD
