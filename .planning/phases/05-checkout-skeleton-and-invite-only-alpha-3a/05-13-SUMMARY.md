---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 13
subsystem: api
tags: [publishable, manifest, store-resolve, public-fields, route-policy]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: plugin composition seam, route layer, tenancy tables, scoped store
provides:
  - publishable route policy in the manifest contract
  - publishable_keys and store_hosts tables with instance-level scope listing
  - resolveStore key-then-host resolution
  - loadPublicFields / parsePublicFields response allow-list filter
  - defineRoute publishable policy form that fails closed until the gate
affects: [public API gate, key management, public routes, publishable rate limits]

actuals:
  tokens: 12007
  tasks: 3
  commits: 5

plan_head_before: f941e866933a9feec3e4f82c97ab99b42b8465f4
plan_head_after: 597c034dee45618bcefec1f65db0368d88f80558

tech-stack:
  added: []
  patterns:
    - route_policy def separate from screen policy so publishable cannot be a screen permission
    - checkPublicFieldFiles is folder-aware and kept apart from pure validateManifest
    - instance-level tables use for_tenant / for_store so pre-scope lookup avoids RLS

key-files:
  created:
    - packages/contracts/rfc/0006-publishable-policy.md
    - packages/contracts/test/manifest-publishable.test.mjs
    - .changeset/publishable-route-policy.md
    - docs/api.md
    - packages/runtime/migrations/core/0120_publishable_keys.sql
    - packages/runtime/src/tenancy/store-resolve.mjs
    - packages/runtime/test/tenancy/store-resolve.test.mjs
    - packages/runtime/src/http/public-fields.mjs
    - packages/runtime/test/http/public-fields.test.mjs
  modified:
    - packages/contracts/schemas/plugin-manifest.schema.json
    - packages/contracts/types/manifest.d.ts
    - packages/contracts/src/manifest/validate.mjs
    - packages/contracts/public-surface.json
    - packages/runtime/tools/scope-tables.json
    - packages/runtime/src/http/route.mjs
    - packages/runtime/test/http/route.test.mjs
    - docs/start-here.md

key-decisions:
  - "Exact Origin match on every non-embed publishable route; embed is GET-only host resolution with no Origin check"
  - "key_prefix stores the first 8 characters of the key for display; only sha256 hashes are looked up"
  - "Publishable defineRoute rateLimit may be an integer 1..10000 (mapped to capacity and per_second)"

patterns-established:
  - "Instance-level pre-scope tables name scope columns for_tenant and for_store and list a reason in scope-tables.json"
  - "Publishable fails closed in the layer (non-public policy needs a signed-in actor) until the gate plan replaces the branch"

requirements-completed: [API-02]

coverage:
  - id: D1
    description: Manifest accepts publishable with public_fields, embed and rate_limit; screen permission refuses publishable; missing allow-list file is refused by checkPublicFieldFiles
    requirement: API-02
    verification:
      - kind: unit
        ref: packages/contracts/test/manifest-publishable.test.mjs#a publishable route without public_fields is refused
        status: pass
      - kind: unit
        ref: packages/contracts/test/manifest-publishable.test.mjs#two routes may share one allow-list file and each path is checked on its own
        status: pass
    human_judgment: false
  - id: D2
    description: Store resolves from publishable key first, then host; revoked or unknown key never falls back; neither gives null
    requirement: API-02
    verification:
      - kind: unit
        ref: packages/runtime/test/tenancy/store-resolve.test.mjs#a revoked key with a known host does not resolve and does not fall back to the host
        status: pass
      - kind: unit
        ref: packages/runtime/test/tenancy/store-resolve.test.mjs#the key wins over a host that maps to another store
        status: pass
    human_judgment: false
  - id: D3
    description: Response allow-list removes every field not named, including nested array fields; empty allow-list is a load error
    requirement: API-02
    verification:
      - kind: unit
        ref: packages/runtime/test/http/public-fields.test.mjs#fields inside arrays are filtered element by element
        status: pass
      - kind: unit
        ref: packages/runtime/test/http/public-fields.test.mjs#an allow-list that names no field is a load error
        status: pass
    human_judgment: false
  - id: D4
    description: defineRoute accepts publishable, refuses raw body and bad rates, and fails closed with 401 without the gate
    requirement: API-02
    verification:
      - kind: unit
        ref: packages/runtime/test/http/route.test.mjs#publishable with a raw body is refused
        status: pass
      - kind: unit
        ref: packages/runtime/test/http/route.test.mjs#a publishable route fails closed without the gate
        status: pass
    human_judgment: false

duration: 8min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 13: Publishable policy foundation Summary

**Manifest `publishable` policy, hashed key tables, key-then-host store resolution, response field filter, and `defineRoute` publishable form that fails closed until the gate.**

## Performance

- **Duration:** 8 min
- **Started:** 2026-12-06T01:00:57Z
- **Completed:** 2026-12-06T01:08:52Z
- **Tasks:** 3
- **Files modified:** 17

## Accomplishments

- Contract accepts `publishable` on routes only (`route_policy`), with required `public_fields` and optional `embed` / `rate_limit`; `checkPublicFieldFiles` refuses missing or out-of-folder allow-lists.
- `publishable_keys` and `store_hosts` are instance-level; `resolveStore` prefers an active key and never falls back after a bad key.
- `defineRoute` knows `{ publishable: true }`, requires a filter (except embed GET), refuses raw bodies, and answers 401 without the gate.

## Task Commits

Each task was committed atomically in the monorepo on `active-dev`:

1. **Task 1 (RFC):** `a589c1c` — docs(contracts): add the publishable route policy proposal
2. **Task 1 (contract):** `bf38ee7` — feat(contracts): accept the publishable route policy in manifests
3. **Task 1 (docs page):** `a363432` — docs: start the public api page
4. **Task 2:** `96c7da8` — feat(runtime): add store resolution and response field filters
5. **Task 3:** `597c034` — feat(runtime): accept the publishable policy form in route definitions

## Files Created/Modified

- `packages/contracts/rfc/0006-publishable-policy.md` — Origin rule and embed exception
- `packages/contracts/schemas/plugin-manifest.schema.json` — `route_policy`, publishable fields
- `packages/contracts/src/manifest/validate.mjs` — cross-checks and `checkPublicFieldFiles`
- `packages/runtime/migrations/core/0120_publishable_keys.sql` — key and host tables
- `packages/runtime/src/tenancy/store-resolve.mjs` — key-first store resolution
- `packages/runtime/src/http/public-fields.mjs` — dotted-path response filter
- `packages/runtime/src/http/route.mjs` — publishable policy form
- `docs/api.md` — Public API page, Publishable Routes section

## Decisions Made

- Exact Origin match for non-embed publishable routes; embed is GET-only host resolution (RFC draft for owner review).
- `key_prefix` is the first 8 characters of the key; lookup uses `sha256:` hashes with constant-time confirmation.
- Publishable `rateLimit` may be a plain integer 1..10000 in `defineRoute`, matching the manifest unit.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Bare `[]` allow path was accepted**
- **Found during:** Task 2
- **Issue:** A path of only `[]` kept every array element whole instead of failing at load.
- **Fix:** Reject when the last segment is a bare `[]` with no field after it.
- **Files modified:** `packages/runtime/src/http/public-fields.mjs`
- **Commit:** `96c7da8`

**2. [Rule 3 - Blocking] Biome reformatted a one-package changeset**
- **Found during:** Task 1
- **Issue:** Biome's markdown formatter collapsed a single-package Changesets frontmatter into a heading.
- **Fix:** Keep a YAML comment in the frontmatter so Biome leaves the closing `---` intact.
- **Files modified:** `.changeset/publishable-route-policy.md`
- **Commit:** `bf38ee7`

### Deferred Issues

None.

## Threat Flags

None beyond the plan threat model (T-5-68, T-5-69, T-5-77 mitigated and tested).

## Verification Results

| Command | Result |
| --- | --- |
| `node --test packages/contracts/test/manifest-publishable.test.mjs` | pass |
| `npm run surface:check -w @stallforge/contracts` | pass |
| `npm run test:contract` | pass |
| `node --test packages/runtime/test/tenancy/store-resolve.test.mjs packages/runtime/test/http/public-fields.test.mjs` | pass |
| `npm run test:conformance-pg` | pass |
| `node --test packages/runtime/test/http/route.test.mjs` | pass |
| `npm run test:route-policy` | pass |
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| Hosted CI | NOT RUN |

## Known Stubs

None.

## Self-Check: PASSED

- Created artifacts found on disk.
- Commits `a589c1c`, `bf38ee7`, `a363432`, `96c7da8`, `597c034` are ancestors of HEAD.
- Monorepo pushed: `f941e86..597c034 active-dev -> active-dev`.
