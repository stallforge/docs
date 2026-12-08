---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 02
subsystem: runtime-host
tags: [dispatch, slots, plugins, settings, gates, core-plugins, idempotency]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: composition seam (slots:call, plugins:call) and slot shape bumps
provides:
  - Real host createSlotsArea and createPluginsArea with shape validation and depth 8
  - Store-scoped plugin settings with tenant/platform/default fallback
  - Manifest route idempotency passthrough
  - Six gate stage scripts (contract, route-policy, import-boundary, soak, load, e2e)
  - Plugin import boundary check and core-plugin build/install helper
affects:
  - checkout tracer and commerce core plugins
  - merge gate and nightly stage runners

actuals:
  tokens: 12615
  tasks: 4
  commits: 6

plan_head_before: 6fab88af70ca747415de4698f2a2a87c7c1a8c41
plan_head_after: 4af7d9083bf92ef13eb488259443fe7a4567183f

tech-stack:
  added: []
  patterns:
    - AsyncLocalStorage depth guard for in-process host-mediated calls
    - Settings read order store → tenant → platform → manifest default
    - Gate stages defined as workspace npm scripts found by stage.mjs

key-files:
  created:
    - packages/runtime/src/host/dispatch.mjs
    - packages/runtime/test/host/dispatch.test.mjs
    - packages/runtime/test/host/scoped-settings.test.mjs
    - scripts/lib/plugin-imports.mjs
    - scripts/lib/plugin-imports.test.mjs
    - scripts/check-plugin-imports.mjs
    - scripts/lib/core-plugins.mjs
    - scripts/lib/core-plugins.test.mjs
    - scripts/lib/fixtures/core-plugin-sample/plugin.json
    - scripts/lib/fixtures/core-plugin-sample/src/index.ts
  modified:
    - packages/runtime/src/host/index.mjs
    - packages/runtime/src/host/areas.mjs
    - packages/runtime/src/loader/routes.mjs
    - packages/runtime/tools/check-boundaries.mjs
    - packages/runtime/package.json
    - packages/contracts/package.json
    - packages/plugin-sdk/package.json

key-decisions:
  - "buildCorePlugin uses public checkPlugin (builds twice) because buildBundle is not exported from @stallforge/cli"
  - "installCorePlugins takes { name, bundleDir } entries so callers pass verified build folders"
  - "Plugin import check treats node: and non-SDK packages as violations; database-postgres is skipped"

patterns-established:
  - "Host never retries provider or service calls; idempotency keys pass through untouched"
  - "Gate stages must run real tests; stage.mjs stays untouched and finds workspace scripts"

requirements-completed: [TRU-05]

coverage:
  - id: D1
    description: Real host slots.call and plugins.call with shape checks, no automatic retry, depth limit 8
    requirement: TRU-05
    verification:
      - kind: unit
        ref: packages/runtime/test/host/dispatch.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Plugin settings read store then tenant then platform then default; secrets refused
    verification:
      - kind: unit
        ref: packages/runtime/test/host/scoped-settings.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Six gate stages run real tests with no NOT RUN
    verification:
      - kind: other
        ref: npm run test:contract|route-policy|import-boundary|soak|load|e2e
        status: pass
    human_judgment: false
  - id: D4
    description: Core plugin list/build/install helper produces verified reproducible bundles
    verification:
      - kind: unit
        ref: scripts/lib/core-plugins.test.mjs
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-12-05
status: complete
---

# Phase 05 Plan 02: Host dispatch, scoped settings, and gate stages Summary

**Real host composition dispatch, store-scoped settings, six non-silent gate stages, and a core-plugin bundle helper for tests.**

## Performance

- **Duration:** 15 min
- **Started:** 2026-12-05T22:03:17Z
- **Completed:** 2026-12-05T22:18:43Z
- **Tasks:** 4
- **Files modified:** 17

## Accomplishments

- Host `slots.call` / `plugins.call` match fake-host rules with slot-shape validation, one-shot provider calls, and AsyncLocalStorage depth limit 8
- Plugin settings resolve store → tenant → platform → manifest default; secrets stay unreadable
- Contract, route-policy, import-boundary, soak, load, and e2e stages each run real checks (no NOT RUN)
- `listCorePlugins` / `buildCorePlugin` / `installCorePlugins` build verified reproducible bundles for test images

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Host dispatch areas** - `8f7f466` (feat)
2. **Task 2: Scoped plugin settings** - `9a19e5d` (feat)
3. **Task 3a: Plugin import check** - `b307611` (feat)
4. **Task 3b: Gate stage scripts** - `0839de6` (test)
5. **Task 4: Core plugin helper** - `1651ae5` (build)
6. **Follow-up: brand import via package export** - `4af7d90` (fix)

## Stage wall times (first full measurement)

| Stage | Wall ms |
|-------|---------|
| contract | 6441 |
| route-policy | 1567 |
| import-boundary | 110 |
| soak | 12437 |
| load | 1103 |
| e2e | 2043 |

Soak requires `PG_TEST_URL` and `PG_PLUGIN_BUNDLE` (same as the dedicated CI outbox-soak job).

## Boundary baseline

- `node packages/runtime/tools/check-boundaries.mjs --root packages/runtime` passed at HEAD before the new plugin-folder-literal rule; with only `database-postgres` present the new rule adds zero hits (that name remains the allowed exception).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] buildBundle is not a public CLI export**
- **Found during:** Task 4
- **Issue:** Plan named `buildBundle` from the CLI package; only `writeBundle` / `verifyBundle` are on `@stallforge/cli/bundle`, and `checkPlugin` is on `@stallforge/cli`
- **Fix:** `buildCorePlugin` calls `checkPlugin({ builds: 2 })` then `writeBundle` / `verifyBundle` (same dual-build guarantee, public surface only)
- **Files modified:** `scripts/lib/core-plugins.mjs`
- **Commit:** `1651ae5`

**2. [Rule 1 - Bug] Plugin-imports brand path import**
- **Found during:** Task 4 acceptance check
- **Issue:** New scripts imported `packages/contracts/src/brand` by path
- **Fix:** Import `@stallforge/contracts/brand` instead
- **Files modified:** `scripts/lib/plugin-imports.mjs`, `scripts/lib/plugin-imports.test.mjs`
- **Commit:** `4af7d90`

**3. [Rule 3 - Blocking] Stage commit message length**
- **Found during:** Task 3
- **Issue:** Plan’s long stage-script subject exceeded commitlint 72-char header limit
- **Fix:** Shortened to `test: wire contract route policy and gate stages`
- **Commit:** `0839de6`

Other notes: plugin-imports fixture reports two violations (`node:fs` and contracts subpath) rather than “exactly one”; both are required by the stated allow-list. `scripts/stage.mjs` and `scripts/ci-local.sh` were not modified.

## Threat Mitigations

| Threat | Disposition | Evidence |
|--------|-------------|----------|
| T-5-06 provider/callee elevation | mitigate | dispatch tests 1 and 4; claimant and dependency checks |
| T-5-07 nested call DoS | mitigate | depth 8 ALS test |
| T-5-08 cross-store settings leak | mitigate | scoped-settings tests 1 and 3 |

## Verification

- `npm run lint` — pass
- `npm run typecheck` — pass
- `npm test` — pass
- `npm run test:contract` / `test:route-policy` / `test:import-boundary` / `test:soak` / `test:load` / `test:e2e` — pass (no NOT RUN)
- `npm run plan-ids:check` — pass
- `npm run brand:check` — pass
- Hosted CI — NOT RUN

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: `packages/runtime/src/host/dispatch.mjs`
- FOUND: `scripts/lib/core-plugins.mjs`
- FOUND: `scripts/check-plugin-imports.mjs`
- FOUND: commits `8f7f466`, `9a19e5d`, `b307611`, `0839de6`, `1651ae5`, `4af7d90` ancestors of HEAD
