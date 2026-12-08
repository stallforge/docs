---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 00
subsystem: plugin-composition
tags: [manifest, sdk, slots, plugins, money, rfc]

requires:
  - phase: 04-postgres-data-layer-outbox-hot-activation
    provides: plugin-sdk facade, fake host, contracts manifest schema, money reference
provides:
  - Accepted RFC 0001 for host-mediated plugin composition
  - Manifest capabilities slots:call and plugins:call, services key, route idempotency
  - SDK facade and fake-host enforcement for slot and plugin calls
  - @stallforge/plugin-sdk/money subpath export
  - Concepts page for composition rules
affects:
  - 05-checkout-skeleton-and-invite-only-alpha-3a (tracer and commerce plugins)

actuals:
  tokens: 9904
  tasks: 4
  commits: 5

plan_head_before: f3ea457779e84bd16131a005a1d6a23e2f31c2c5
plan_head_after: 1818ec40902950dc9cf7b6a52eba636b2f61dd03

tech-stack:
  added: []
  patterns:
    - Host-mediated slots.call and plugins.call with depth limit 8
    - Saga-style multi-plugin work without cross-plugin transactions
    - Money helpers consumed only through the SDK money subpath

key-files:
  created:
    - packages/contracts/rfc/0001-plugin-composition.md
    - packages/contracts/test/manifest-composition.test.mjs
    - packages/plugin-sdk/src/money.mjs
    - packages/plugin-sdk/types/money.d.ts
    - packages/plugin-sdk/test/composition-fake.test.mjs
    - packages/plugin-sdk/test/money-export.test.mjs
    - .changeset/plugin-composition-seam.md
    - docs/concepts.md
  modified:
    - packages/contracts/schemas/plugin-manifest.schema.json
    - packages/contracts/types/manifest.d.ts
    - packages/contracts/src/manifest/validate.mjs
    - packages/contracts/public-surface.json
    - packages/plugin-sdk/src/facade.mjs
    - packages/plugin-sdk/src/host-fake.mjs
    - packages/plugin-sdk/src/surface.mjs
    - packages/plugin-sdk/package.json
    - packages/plugin-sdk/types/sdk.d.ts
    - docs/README.md
    - scripts/lib/scan.mjs
    - biome.json

key-decisions:
  - "Owner chose option-a: host-mediated slot calls and declared service calls; keep slots:call, plugins:call and services names"
  - "Money tests import the package subpath through brand.packageScope so source never carries a brand literal"

patterns-established:
  - "Plugin-to-plugin reachability is only via declared services plus plugins:call and dependencies"
  - "Multi-mode slot calls require an explicit provider; exclusive slots use the single claimant"
  - "Nested host-mediated calls fail with unavailable once depth exceeds 8"

requirements-completed: [COR-08]

coverage:
  - id: D1
    description: Manifest accepts slots:call, plugins:call, services and route idempotency; rejects foreign-table keys and bad composition
    requirement: COR-08
    verification:
      - kind: unit
        ref: packages/contracts/test/manifest-composition.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Fake host enforces capability, dependency, service allow-list, depth limit and table isolation for composition calls
    requirement: COR-08
    verification:
      - kind: unit
        ref: packages/plugin-sdk/test/composition-fake.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: SDK money subpath matches contracts money reference for golden vectors
    verification:
      - kind: unit
        ref: packages/plugin-sdk/test/money-export.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Concepts page documents composition rules and links RFC 0001
    verification:
      - kind: other
        ref: npm run plan-ids:check && npm run brand:check && npm run lint
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-05
status: complete
---

# Phase 05 Plan 00: Plugin composition seam Summary

**Host-mediated slot and plugin service calls, table isolation by physical names, and an SDK money export — locked in RFC 0001 before any commerce plugins.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-05T21:50:51Z
- **Completed:** 2026-12-05T21:55:40Z
- **Tasks:** 4/4
- **Files modified:** 20

## Accomplishments

- Recorded owner option-a as RFC 0001 (accepted) and extended the manifest schema with `slots:call`, `plugins:call`, `services`, and route `idempotency`.
- Implemented SDK `slots.call` / `plugins.call` with fake-host enforcement (capability, dependencies, services allow-list, depth 8) and the `money` subpath export.
- Documented composition rules on `docs/concepts.md` and linked them from the docs index.

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Owner picks composition mechanism** - recorded as option-a (no monorepo commit; owner decision already given)
2. **Task 2: Contract diff first** - `a8a20a9` (feat)
3. **Task 3: SDK facade, fake host and money export** - `80d9c8a` (test RED), `bb56991` (feat GREEN), `10b8b0a` (fix brand import)
4. **Task 4: Concepts page and local gates** - `1818ec4` (docs)

**Plan metadata:** skipped (commit_docs disabled for the planning repo)

## TDD Gate Compliance

- **RED:** composition and money tests committed in `80d9c8a`. Target test `a plugin without plugins:call gets capability_denied from sdk.plugins.call` failed with missing `sdk.plugins` area. Evidence: `.gsd/tdd-evidence/05-00/red.json` — `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK`. Semantic assessment: VALID_RED (isolation case already green from pre-existing data isolation; call and money behaviors failed as planned).
- **GREEN:** facade METHODS, host-fake dispatch, money re-exports and surface sync in `bb56991`; all six new behaviors pass.
- **REFACTOR:** none beyond the brand-literal fix commit.

## Files Created/Modified

- `packages/contracts/rfc/0001-plugin-composition.md` - Accepted composition RFC
- `packages/contracts/schemas/plugin-manifest.schema.json` - Capabilities, services, route idempotency
- `packages/contracts/src/manifest/validate.mjs` - Cross-field composition rules
- `packages/plugin-sdk/src/facade.mjs` / `host-fake.mjs` - Call areas and depth guard
- `packages/plugin-sdk/src/money.mjs` - Money helper re-exports
- `docs/concepts.md` - How plugins work together

## Decisions Made

- Owner option-a: host-mediated slot calls and declared service calls; keep capability names `slots:call` and `plugins:call` and the `services` key unchanged.
- Money export tests resolve the package subpath via `brand.packageScope` so brand:check stays green.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Brand literals in RFC and money test import**
- **Found during:** Task 2 verify / Task 4 gates
- **Issue:** RFC draft and `@stallforge/plugin-sdk/money` import tripped `brand:check`
- **Fix:** Removed product-name literals from the RFC; money test imports through `brand.packageScope`; skipped `.gsd` in the text scanner and Biome
- **Files modified:** RFC, `money-export.test.mjs`, `scripts/lib/scan.mjs`, `biome.json`
- **Commit:** folded into Task 2 commit for RFC; `10b8b0a` for the SDK/test tooling fix

**2. [Rule 2 - Missing critical functionality] Docs index link for concepts page**
- **Found during:** Task 4
- **Issue:** New `docs/concepts.md` would be an orphan under DOC-07
- **Fix:** Linked from `docs/README.md`
- **Files modified:** `docs/README.md`
- **Commit:** `1818ec4`

## Verification Results

From monorepo root (all exit 0):

- `npm run lint`
- `npm run typecheck`
- `npm test -w @stallforge/contracts` (322 pass)
- `npm test -w @stallforge/plugin-sdk` (207 pass)
- `npm run plan-ids:check`
- `npm run brand:check`

Hosted CI: NOT RUN (owner D-01 / exhausted runner).

`packages/contracts/error-codes.json` unchanged since plan start tip `f3ea457`.

## Self-Check: PASSED

- FOUND: `packages/contracts/rfc/0001-plugin-composition.md`
- FOUND: `packages/plugin-sdk/src/money.mjs`
- FOUND: `docs/concepts.md`
- FOUND: commit `a8a20a9` (ancestor of HEAD)
- FOUND: commit `80d9c8a` (ancestor of HEAD)
- FOUND: commit `bb56991` (ancestor of HEAD)
- FOUND: commit `10b8b0a` (ancestor of HEAD)
- FOUND: commit `1818ec4` (ancestor of HEAD)
