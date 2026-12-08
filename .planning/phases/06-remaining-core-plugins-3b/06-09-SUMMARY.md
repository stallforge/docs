---
phase: 06-remaining-core-plugins-3b
plan: 09
subsystem: api
tags: [settings, vault, tenancy, numbers, rbac, narrowing, admin-cli]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: bulk routes and shared core.routes / assemble wiring from 06-08
provides:
  - Settings HTTP API through host setSetting/setSecret and declared settings
  - Tenant and store provisioning routes gated by tenancy mode
  - Number series define and list routes
  - admin CLI over those routes with token-file auth
  - Assignment narrowing storage, resolution and authorize checks
affects:
  - 06-15 invoicing series consumers
  - Phase 7 admin roles UI for assignment narrowing

actuals:
  tokens: 22442
  tasks: 4
  commits: 7

plan_head_before: b04322e7151cb6da8e7311399978632598e00e06
plan_head_after: 9957bfc433a2577e60a9c4fc4e5fa641bda67195

tech-stack:
  added: []
  patterns:
    - Runtime admin routes use shared admin-support guarded mapping and resolveScope
    - Secrets stay write-only over HTTP; vault metadata only on GET
    - Assignment narrowing fails closed when the request omits a narrowed dimension

key-files:
  created:
    - stallforge-monorepo/packages/runtime/src/settings/declared.mjs
    - stallforge-monorepo/packages/runtime/src/http/admin-support.mjs
    - stallforge-monorepo/packages/runtime/src/http/settings.routes.mjs
    - stallforge-monorepo/packages/runtime/src/http/tenancy.routes.mjs
    - stallforge-monorepo/packages/runtime/src/http/numbers.routes.mjs
    - stallforge-monorepo/packages/runtime/src/commands/admin.mjs
    - stallforge-monorepo/packages/runtime/migrations/core/0150_assignment_narrowing.sql
    - stallforge-monorepo/packages/runtime/test/http/settings.routes.test.mjs
    - stallforge-monorepo/packages/runtime/test/http/tenancy.routes.test.mjs
    - stallforge-monorepo/packages/runtime/test/http/numbers.routes.test.mjs
    - stallforge-monorepo/packages/runtime/test/commands/admin.test.mjs
    - stallforge-monorepo/packages/runtime/test/rbac/narrowing.test.mjs
    - stallforge-monorepo/.changeset/runtime-admin-settings-narrowing.md
  modified:
    - stallforge-monorepo/packages/runtime/src/http/core.routes.mjs
    - stallforge-monorepo/packages/runtime/src/kernel/assemble.mjs
    - stallforge-monorepo/packages/runtime/src/rbac/policies.mjs
    - stallforge-monorepo/packages/runtime/src/rbac/actors.mjs
    - stallforge-monorepo/packages/runtime/src/rbac/resolver.mjs
    - stallforge-monorepo/packages/runtime/src/rbac/authorize.mjs
    - stallforge-monorepo/packages/runtime/src/commands/index.mjs
    - stallforge-monorepo/docs/api.md

key-decisions:
  - "Settings API lives in the runtime, not a plugin"
  - "Secret settings stay instance-wide"
  - "Provisioning answers 412 until tenancy modes unlock after 1.0"
  - "Defer tenancy.provision SDK until a sign-up plugin exists"
  - "Series route lets operators define order and invoice series on a fresh install"

patterns-established:
  - "Admin route modules export createXRoutes(get) plus unbound routes for check-routes"
  - "Value schemas that need string|number|boolean use anyOf for Ajv strict mode"

requirements-completed: [RBC-06, MTS-12, MTS-13]

coverage:
  - id: D1
    description: Staff sets and reads declared plugin settings over HTTP; plugin reads plain values
    requirement: MTS-12
    verification:
      - kind: unit
        ref: packages/runtime/test/http/settings.routes.test.mjs#tracer: set a plugin setting over HTTP and the plugin reads it
        status: pass
    human_judgment: false
  - id: D2
    description: Secret settings are sealed, never returned, and unread by plugins
    requirement: MTS-12
    verification:
      - kind: unit
        ref: packages/runtime/test/http/settings.routes.test.mjs#a secret is sealed, never returned, and unread by the plugin
        status: pass
    human_judgment: false
  - id: D3
    description: Mode 1 provisioning answers 412; unlocked mode creates tenants with idempotency
    requirement: MTS-13
    verification:
      - kind: unit
        ref: packages/runtime/test/http/tenancy.routes.test.mjs#mode 1 refuses tenant create with precondition_failed and writes no row
        status: pass
    human_judgment: false
  - id: D4
    description: Operators define and list number series; allocate yields the formatted first number
    requirement: MTS-12
    verification:
      - kind: unit
        ref: packages/runtime/test/http/numbers.routes.test.mjs#define and list a series, then allocate the first number
        status: pass
    human_judgment: false
  - id: D5
    description: admin CLI calls the same routes with token-file only
    requirement: MTS-12
    verification:
      - kind: unit
        ref: packages/runtime/test/commands/admin.test.mjs#--token is refused and failures print the error code
        status: pass
    human_judgment: false
  - id: D6
    description: Assignment narrowing enforced by authorizer; fails closed without a value
    requirement: RBC-06
    verification:
      - kind: unit
        ref: packages/runtime/test/rbac/narrowing.test.mjs#a route scope hook enforces narrowing
        status: pass
    human_judgment: false

duration: 33min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 09: Settings, Provisioning, Series and Narrowing Summary

**Operators can set plugin settings and secrets, provision tenants when mode allows, define number series, and narrow role assignments by region or sales channel.**

## Performance

- **Duration:** 33 min
- **Started:** 2026-12-07T20:27:05Z
- **Completed:** 2026-12-07T21:00:32Z
- **Tasks:** 4/4
- **Files modified:** 21

## Accomplishments

- Settings API writes through the host vault for secrets and settings table for plain values; plugins still cannot read secrets
- Tenant/store POSTs require idempotency keys, answer 412 in mode 1, and work for platform-scoped API-key actors when unlocked
- Number series define/list routes plus `admin` CLI, docs, and changeset
- Nullable `narrowing_json` on assignments with authorize fail-closed checks

## Task Commits

1. **Task 1: Settings API end to end** - `34d270c` (feat)
2. **Task 2: Provisioning and series routes** - `560b942` (test) + `0286893` (feat)
3. **Task 3: Admin command, docs and changeset** - `a85ab44` (test) + `b6150f8` (feat)
4. **Task 4: Assignment narrowing** - `0221ef3` (test) + `9957bfc` (feat)

## Files Created/Modified

- `packages/runtime/src/http/settings.routes.mjs` — GET/PUT settings
- `packages/runtime/src/http/tenancy.routes.mjs` — tenant list/create and store create
- `packages/runtime/src/http/numbers.routes.mjs` — series list/define
- `packages/runtime/src/commands/admin.mjs` — CLI client
- `packages/runtime/migrations/core/0150_assignment_narrowing.sql` — additive narrowing column
- `packages/runtime/src/rbac/{actors,resolver,authorize}.mjs` — narrowing pipeline
- `docs/api.md` — operator API section and narrowing subsection

## Decisions Made

Followed the owner-accepted recommendations: settings in runtime, instance-wide secrets, mode-gated provisioning with 412, deferred tenancy SDK, series routes here (NUM-06 stays with plan 06-15).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Ajv rejects union `type` arrays**
- **Found during:** Task 1
- **Issue:** `{ type: ['string','number','boolean'] }` fails Ajv strict mode
- **Fix:** Use `anyOf` of three typed schemas
- **Files modified:** `packages/runtime/src/http/settings.routes.mjs`
- **Committed in:** `34d270c`

**2. [Rule 2 - Missing critical] Idempotency harness for provisioning tests**
- **Found during:** Task 2
- **Issue:** Replay test needs a real idempotency store; makeLayer defaults to null
- **Fix:** Wire `createIdempotency` into tenancy and numbers test layers
- **Files modified:** `packages/runtime/test/http/tenancy.routes.test.mjs`, `numbers.routes.test.mjs`
- **Committed in:** `0286893`

**Total deviations:** 2 auto-fixed (Rule 3 ×1, Rule 2 ×1)
**Impact on plan:** Necessary for Ajv and idempotency correctness; no scope creep.

## Issues Encountered

None beyond the deviations above.

## Verification Results

- `node --test` settings, tenancy, numbers, admin, narrowing suites: pass
- `check-routes`, `check-scope`, `check-writers`, `check-boundaries`: pass
- `plan-ids:check`, `brand:check`, `docs:check`: pass
- `npm run ci:local`: pass (13/13 including conformance-sqlite and conformance-pg18)
- PostgreSQL conformance was run as part of `ci:local` (not skipped)

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Settings, provisioning, series and narrowing are ready for later admin UI and invoicing (06-15). Seeding default `order` / `order_test` series and wiring store time zone into numbers remains a separate follow-up as noted in the plan.

## Self-Check: PASSED

- Created files present on disk
- Commits `34d270c`, `560b942`, `0286893`, `a85ab44`, `b6150f8`, `0221ef3`, `9957bfc` are ancestors of HEAD
- SUMMARY path: `.planning/phases/06-remaining-core-plugins-3b/06-09-SUMMARY.md`
