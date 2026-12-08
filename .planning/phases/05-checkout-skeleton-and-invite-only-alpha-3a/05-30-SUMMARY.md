---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 30
subsystem: api
tags: [publishable, gate, origin, cors, route-policy, public-fields]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: publishable policy form, store resolution, public-fields filter
provides:
  - createPublishableGate with uniform 403, exact Origin match, embed and preflight
  - buildRoutes wiring of gate plus field filter for publishable plugin routes
  - route-policy check that lists publishable routes and fails without an allow-list file
affects: [public API keys, storefront routes, rate limits]

actuals:
  tokens: 10547
  tasks: 2
  commits: 3

plan_head_before: 5fc894de68e4efba36ee63add416e57390feea2d
plan_head_after: ab0753dce81a5af3a8747d4e8276330afd4feb7d

tech-stack:
  added: []
  patterns:
    - publishable gate as pure admit/preflight/wrap; buildRoutes installs the wrap
    - without a gate, buildRoutes installs a refusing handler so publishable stays closed
    - OPTIONS companions for publishable paths carry the same policy kind

key-files:
  created:
    - packages/runtime/src/http/publishable.mjs
    - packages/runtime/test/http/publishable.test.mjs
  modified:
    - packages/runtime/src/loader/routes.mjs
    - packages/runtime/src/http/route.mjs
    - packages/runtime/src/http/layer.mjs
    - packages/runtime/src/loader/boot.mjs
    - packages/runtime/src/kernel/loader-adapter.mjs
    - packages/runtime/tools/check-routes.mjs
    - packages/runtime/test/http/route.test.mjs
    - docs/api.md

key-decisions:
  - "Origin compare lower-cases scheme and host then exact-matches; null and empty lists deny"
  - "Empty allowed_routes admits every publishable route key for that store"
  - "buildRoutes without a gate refuses with the same uniform 403"

patterns-established:
  - "Layer skips staff auth for publishable; the gate wrap owns key, origin and route checks"
  - "check-routes scans plugin manifests under plugins/ and lists allow-list paths"

requirements-completed: [API-01]

coverage:
  - id: D1
    description: Gate admits only matching key, origin and route; denials share one 403 body; embed and preflight behave as specified
    requirement: API-01
    verification:
      - kind: unit
        ref: packages/runtime/test/http/publishable.test.mjs#denial: wrong origin with a valid key returns the same 403 body
        status: pass
      - kind: unit
        ref: packages/runtime/test/http/publishable.test.mjs#preflight OPTIONS for an allowed origin returns CORS headers without credentials
        status: pass
    human_judgment: false
  - id: D2
    description: buildRoutes wraps publishable handlers with gate and field filter; staff routes refuse a publishable key
    requirement: API-01
    verification:
      - kind: unit
        ref: packages/runtime/test/http/publishable.test.mjs#buildRoutes wires the gate and field filter around a publishable plugin route
        status: pass
      - kind: unit
        ref: packages/runtime/test/http/publishable.test.mjs#a publishable key does not open a staff permission route
        status: pass
    human_judgment: false
  - id: D3
    description: Route-policy check lists publishable routes with allow-list paths and fails when the file is missing
    requirement: API-01
    verification:
      - kind: unit
        ref: packages/runtime/test/http/publishable.test.mjs#check-routes lists publishable routes and fails without an allow-list file
        status: pass
      - kind: other
        ref: npm run test:route-policy
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 30: Publishable Gate Summary

**Publishable gate admits browser storefront routes by key, exact Origin and route allow-list, wired through buildRoutes with field filtering and route-policy listing.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-12-06T01:25:52Z
- **Completed:** 2026-12-06T01:31:40Z
- **Tasks:** 2
- **Files modified:** 10

## Accomplishments

- Added `createPublishableGate` with uniform 403 denials, embed host resolution, and CORS preflight without credentials.
- Wired the gate and public-fields filter around plugin routes; OPTIONS companions for non-embed publishable paths.
- Extended `check-routes` to scan plugin manifests, list publishable routes with allow-list paths, and fail when a file is missing.
- Documented Origins and Keys in `docs/api.md`.

## Task Commits

1. **Task 1: The publishable gate** - `843db83` (feat)
2. **Task 2: Wire the gate and field filter** - `30bcd86` (feat)
3. **Docs: Origins and Keys** - `ab0753d` (docs)

## Files Created/Modified

- `packages/runtime/src/http/publishable.mjs` - Gate: normalizeOrigin, admit, preflight, wrap
- `packages/runtime/test/http/publishable.test.mjs` - Table tests for denials, embed, preflight, wiring and check-routes
- `packages/runtime/src/loader/routes.mjs` - buildRoutes wraps publishable handlers and field filters
- `packages/runtime/src/http/route.mjs` - OPTIONS method allowed for preflight companions
- `packages/runtime/src/http/layer.mjs` - Skip staff auth for publishable policy
- `packages/runtime/src/loader/boot.mjs` - Accept publishable/public route policies; pass gate into buildRoutes
- `packages/runtime/src/kernel/loader-adapter.mjs` - Create and pass publishableGate to the loader
- `packages/runtime/tools/check-routes.mjs` - Plugin manifest scan and publishable listing
- `packages/runtime/test/http/route.test.mjs` - Fail-closed without gate via buildRoutes
- `docs/api.md` - Origins and Keys section

## Decisions Made

- Compare origins after lower-casing scheme and host, then exact string match.
- Empty `allowed_routes` means every publishable route for that store.
- Without a gate, buildRoutes installs a refusing handler so publishable stays closed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Layer, boot and loader-adapter wiring**
- **Found during:** Task 2
- **Issue:** Skipping staff auth for publishable and passing the gate into boot/loader was required for the gate wrap to run and for plugins to declare `publishable` without an undeclared-policy refusal; those files were not listed in the plan but the gate plan was meant to replace the fail-closed layer branch.
- **Fix:** Layer skips staff auth when `policy.publishable`; boot accepts `public`/`publishable` as route-only kinds and passes `publishableGate` plus `pluginDir` into `buildRoutes`; loader-adapter creates the gate.
- **Files modified:** `packages/runtime/src/http/layer.mjs`, `packages/runtime/src/loader/boot.mjs`, `packages/runtime/src/kernel/loader-adapter.mjs`
- **Commit:** `30bcd86`

**2. [Rule 2 - Missing critical functionality] OPTIONS method on defineRoute**
- **Found during:** Task 2
- **Issue:** Preflight needs an OPTIONS companion route; defineRoute only allowed GET/POST/PUT/PATCH/DELETE.
- **Fix:** Added OPTIONS with the same idempotency rules as GET.
- **Files modified:** `packages/runtime/src/http/route.mjs`
- **Commit:** `30bcd86`

## TDD Gate Compliance

- **RED:** Stub `publishable.mjs` so tests loaded; target `denial: wrong origin with a valid key returns the same 403 body` failed; `gsd_run check tdd-red-evidence` → `RED_EVIDENCE_OK`.
- **GREEN:** Implemented admit/preflight/wrap; 15 gate unit tests passed, then wiring tests added and passed.
- **REFACTOR:** None beyond import organization for Biome.

## Known Stubs

None.

## Threat Flags

None beyond the plan threat model (T-5-34, T-5-35 mitigated by uniform 403, exact Origin match, and staff-route refusal test).

## Self-Check: PASSED

- FOUND: `packages/runtime/src/http/publishable.mjs`
- FOUND: `packages/runtime/test/http/publishable.test.mjs`
- FOUND: `docs/api.md` Origins and Keys section
- FOUND: commit `843db83`
- FOUND: commit `30bcd86`
- FOUND: commit `ab0753d`

## Verification

| Command | Result |
| --- | --- |
| `node --test packages/runtime/test/http/publishable.test.mjs` | pass |
| `npm run test:route-policy` | pass |
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm run test:contract` | pass |
| `npm test` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| Hosted CI | NOT RUN |
