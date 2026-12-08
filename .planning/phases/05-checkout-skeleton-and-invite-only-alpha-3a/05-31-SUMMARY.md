---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 31
subsystem: api
tags: [keys, rate-limit, session-cookie, publishable, secret-keys, multi-store]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: publishable gate, store resolution, public limiter, customer session token model
provides:
  - staff key routes for publishable and secret keys with rotate and revoke
  - per-key and per-IP publishable rate limits scoped by tenant and store
  - buildSessionCookie with HttpOnly SameSite Secure rules
  - two-store proof for hosts, keys and scoped settings
affects: [public API, checkout limits, customer session]

actuals:
  tokens: 13409
  tasks: 2
  commits: 3

plan_head_before: a2395fde5f6517a023780dada1dac721c46b75cd
plan_head_after: ad0d647053267ea45e7780c956d6dd91050af256

tech-stack:
  added: []
  patterns:
    - createKeyRoutes bound through createCoreRoutes in the kernel assembly
    - publishable gate owns per-key and per-IP limiter checks after admit
    - limitBucketKey always includes tenant and store

key-files:
  created:
    - packages/runtime/src/http/keys.routes.mjs
    - packages/runtime/test/http/keys.routes.test.mjs
  modified:
    - packages/runtime/src/http/core.routes.mjs
    - packages/runtime/src/http/public-limit.mjs
    - packages/runtime/src/http/publishable.mjs
    - packages/runtime/src/rbac/api-keys.mjs
    - packages/runtime/src/rbac/customer-session.mjs
    - packages/runtime/src/rbac/policies.mjs
    - packages/runtime/src/kernel/assemble.mjs
    - packages/runtime/src/kernel/loader-adapter.mjs
    - packages/runtime/src/loader/routes.mjs
    - packages/runtime/test/rbac/api-keys.test.mjs
    - packages/runtime/test/http/public-limit.test.mjs
    - packages/runtime/test/http/publishable.test.mjs
    - packages/runtime/test/rbac/customer-session.test.mjs
    - packages/runtime/test/tenancy/store-resolve.test.mjs
    - docs/api.md

key-decisions:
  - "Staff key permissions are keys:read and keys:write (seeded beside the older apikey:* names)"
  - "Publishable limiter defaults to 10/s; idempotency required or a rate_limit value sets the per_second from that declaration (checkout uses 1)"
  - "createCoreRoutes binds health plus key routes; keys.routes.mjs keeps its own routes export for the route-policy scan"

patterns-established:
  - "Key routes use createKeyRoutes(get) like other staff admin route modules"
  - "Limiter bucket names are tenant:store:kind:id with optional route id"

requirements-completed: [API-03, API-04, API-05, MTS-05, MTS-08]

coverage:
  - id: D1
    description: Staff create, rotate and revoke publishable and secret keys; old values die at once; store-A secret cannot read store B
    requirement: API-03
    verification:
      - kind: unit
        ref: packages/runtime/test/http/keys.routes.test.mjs#staff can create, rotate and revoke a publishable key
        status: pass
      - kind: unit
        ref: packages/runtime/test/http/keys.routes.test.mjs#a secret key from store A cannot read store B data
        status: pass
    human_judgment: false
  - id: D2
    description: Publishable limits are per key and per IP with tenant and store in bucket names; stricter checkout returns 429 with Retry-After
    requirement: API-05
    verification:
      - kind: unit
        ref: packages/runtime/test/http/publishable.test.mjs#two stores sharing one IP do not share a limiter bucket
        status: pass
      - kind: unit
        ref: packages/runtime/test/http/public-limit.test.mjs#publishable default allows ten per second then refuses the eleventh
        status: pass
    human_judgment: false
  - id: D3
    description: buildSessionCookie pins HttpOnly Path=/ SameSite Lax Secure and refuses SameSite=None without Secure
    requirement: API-04
    verification:
      - kind: unit
        ref: packages/runtime/test/rbac/customer-session.test.mjs#buildSessionCookie refuses SameSite=None without Secure
        status: pass
    human_judgment: false
  - id: D4
    description: Two stores resolve their own host and key, keep separate settings, and never open each other
    requirement: MTS-08
    verification:
      - kind: unit
        ref: packages/runtime/test/tenancy/store-resolve.test.mjs#two stores resolve their own host and key, keep separate settings, and never open each other
        status: pass
    human_judgment: false

duration: 37min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 31: Keys, Limits and Session Cookie Summary

Staff can create, rotate and revoke store-scoped publishable and secret keys; publishable traffic is limited per key and per IP with tenant and store in every bucket; `buildSessionCookie` pins the cookie rule; two stores never share hosts, keys, settings or limiter buckets.

## Performance

- **Duration:** 37 min
- **Started:** 2026-12-06T01:46:21Z
- **Completed:** 2026-12-06T02:24:00Z
- **Tasks:** 2
- **Files modified:** 17

## Accomplishments

- Key management routes under `/api/keys` with `keys:read` / `keys:write`, idempotency required on create and rotate, full value shown only then
- Secret key `rotate` on the api-keys service; store-A key cannot authorize store-B scope
- Publishable limiter extended for per-key and per-IP buckets; gate applies limits after admit
- `buildSessionCookie` with SameSite default Lax and SameSite=None refused without Secure
- Docs section "Keys, Limits and the Session Cookie" on the public API page

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Publishable and secret key management** - `c611a4a` (feat)
2. **Task 2: Rate limits, session cookie and per-store proof** - `02200a0` (feat) + `ad0d647` (docs)

## Files Created/Modified

- `packages/runtime/src/http/keys.routes.mjs` - Staff publishable and secret key routes
- `packages/runtime/src/http/core.routes.mjs` - `createCoreRoutes` binds health plus key routes
- `packages/runtime/src/rbac/api-keys.mjs` - Secret key rotate
- `packages/runtime/src/http/public-limit.mjs` - Per-key/per-IP buckets with tenant and store
- `packages/runtime/src/http/publishable.mjs` - Gate applies limiter after admit
- `packages/runtime/src/rbac/customer-session.mjs` - `buildSessionCookie`
- `docs/api.md` - Keys, limits and session cookie section

## Decisions Made

- Seeded `keys:read` and `keys:write` beside existing `apikey:*` policy names so route policies match the plan wording without breaking earlier seeds
- Publishable default 10/s; when `rate_limit` is set use that integer; when only `idempotency: required` use 1/s
- Key routes stay in `keys.routes.mjs` for the route-policy scan; assembly binds them through `createCoreRoutes`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Wire key routes through createCoreRoutes and assemble**
- **Found during:** Task 1
- **Issue:** Key handlers need store and RBAC services; static core routes alone cannot bind them, and exporting key routes from both modules would duplicate the route-policy scan
- **Fix:** `createCoreRoutes(get)` concatenates health and `createKeyRoutes(get)`; `core.routes` exports only health for the scan; `keys.routes.mjs` exports its own routes array; assemble calls `createCoreRoutes`
- **Files modified:** `packages/runtime/src/http/core.routes.mjs`, `packages/runtime/src/kernel/assemble.mjs`
- **Commit:** `c611a4a`

### Other deviations

None material. First feat commit for Task 2 was rejected by commitlint (header over 72 characters); split after a soft reset into `02200a0` and `ad0d647`.

## TDD Gate Compliance

Plan type is `execute` with per-task `tdd="true"`. Tests were written first and kept in the same commit as the runtime change (monorepo rule). RED evidence classifier was not required under `TDD_MODE` (not set); behavior covered by the unit suites listed in coverage.

## Verification Results

| Command | Result |
| --- | --- |
| `node --test` keys + api-keys | pass |
| `npm test -w @stallforge/runtime` | pass (721; 149 skipped PG bundle) |
| `npm run test:route-policy` | pass (105 routes) |
| `npm run lint` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| Hosted CI | NOT RUN |

One intermittent failure of `guard-kernel` tracer readiness under full parallel load was observed once and passed on re-run and in isolation; treated as pre-existing flake, not caused by this plan's files.

## Known Stubs

None.

## Threat Flags

None beyond the plan threat model (T-5-38, T-5-39 mitigated by per-store limiter keys and two-store tests).

## Self-Check: PASSED

- `packages/runtime/src/http/keys.routes.mjs` FOUND
- `packages/runtime/src/http/public-limit.mjs` FOUND
- `docs/api.md` FOUND
- Commits `c611a4a`, `02200a0`, `ad0d647` are ancestors of HEAD
- SUMMARY path written under the phase directory

## Next Steps

Continue the phase with the next incomplete plan after 05-31.
