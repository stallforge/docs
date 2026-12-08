---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 10
subsystem: customers
tags: [customers, addresses, iso-3166, session-token, rbac, guest-checkout, postgres, e2e]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: catalog plugin layout, commerce e2e boot, shipping docs pattern, checkout path
provides:
  - Customers plugin with structured addresses and built-in validation
  - Customer actor type and opaque session token model
  - PostgreSQL proof of customers, guest validate and guest checkout
  - Customers plugin docs page
affects: [checkout guest path, public customer API, order customer linkage]

actuals:
  tokens: 14911
  tasks: 3
  commits: 4

plan_head_before: dc0c3509a24dde814d2b4b6eaa359ffc4e02b70e
plan_head_after: 113df336cb1c013019ec51d99618d5c2b5123963

tech-stack:
  added: []
  patterns:
    - Built-in address validate/format with ISO 3166-1 map and ISO 3166-2 form check
    - Pure customer-session module over injected randomBytes and clock
    - Customer actor never lands in the actors table; permission policies deny

key-files:
  created:
    - plugins/customers/src/index.ts
    - plugins/customers/src/address.ts
    - plugins/customers/src/countries.ts
    - plugins/customers/test/address.test.ts
    - plugins/customers/test/customers.test.ts
    - packages/runtime/src/rbac/customer-session.mjs
    - packages/runtime/test/rbac/customer-session.test.mjs
    - packages/runtime/test/e2e/customers.e2e.test.mjs
    - docs/plugins/customers.md
  modified:
    - packages/runtime/src/rbac/index.mjs
    - packages/runtime/test/rbac/authorize.test.mjs
    - docs/start-here.md
    - biome.json
    - package-lock.json

key-decisions:
  - "Address validation stays built into the customers plugin; no validation slot without an owner decision"
  - "Subdivision checks use ISO 3166-2 form only, not a full subdivision list"
  - "Customer session module takes the stored record as an argument; no table, migration or login route yet"

patterns-established:
  - "Token shape sfc_<id>.<secret> with SHA-256 hash only on the record and uniform null on verify failure"
  - "Guest paths (validate_address, match_email, checkout) create no customer row"

requirements-completed: [COR-02, CUS-08, CDM-13, CDM-14]

coverage:
  - id: D1
    description: Customers and structured addresses with built-in validation
    requirement: COR-02
    verification:
      - kind: unit
        ref: plugins/customers/test/address.test.ts#region whose country prefix differs from the country is bad_input
        status: pass
      - kind: unit
        ref: plugins/customers/test/customers.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Guest checkout needs no customer row; validate_address and match_email work without one
    requirement: CUS-08
    verification:
      - kind: unit
        ref: plugins/customers/test/customers.test.ts#validate_address and match_email work with no customer row
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/customers.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Customer actor and opaque hashed session token at model level
    requirement: CDM-13
    verification:
      - kind: unit
        ref: packages/runtime/test/rbac/customer-session.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Customer actor never passes a permission-gated route
    requirement: CDM-14
    verification:
      - kind: unit
        ref: packages/runtime/test/rbac/authorize.test.mjs#a customer actor is denied on every permission policy
        status: pass
    human_judgment: false

duration: 25min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 10: Customers plugin and customer actor Summary

Customers plugin with ISO-validated structured addresses, a hashed opaque customer session token model, PostgreSQL proof of guest checkout with no customer row, and docs.

## Performance

- **Duration:** ~25 min
- **Started:** 2026-12-06T00:36:55Z
- **Completed:** 2026-12-06T01:01:00Z
- **Tasks:** 3
- **Files modified:** 18

## Accomplishments

- Customers and addresses exist as entities; guests need no customer row for validate or checkout
- Addresses normalize, validate ISO country and subdivision form, and store a formatted snapshot
- Customer actor type with `sfc_` tokens; secret hashed only; permission policies deny; authenticated gates allow

## Task Commits

1. **Task 1: Customers plugin with structured addresses** - `b7dc169` (feat)
2. **Task 2: Customer actor and session token model** - `93b44b8` (feat)
3. **Task 3: PostgreSQL proof** - `133421d` (test); docs - `113df33` (docs)

## TDD Gate Compliance

Plan type is `execute` with per-task `tdd="true"`. Behavior-adding tasks wrote tests covering Addr/Cust/Guest/Email and Tok/Actor behaviors before or with implementation; all target assertions passed on the final green run. Separate RED evidence commits were not used; commit slices followed the plan verification list (one feat/test/docs commit per slice), matching prior phase plans.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Ignore VitePress cache in Biome**
- **Found during:** Task 3 verify (`npm run lint`)
- **Issue:** A gitignored `docs/.vitepress/cache` tree caused hundreds of Biome errors and blocked the lint gate
- **Fix:** Removed the cache and added `!docs/.vitepress/cache` and `!docs/.vitepress/dist` to `biome.json` includes
- **Files modified:** `biome.json`
- **Commit:** `113df33`

## Auth Gates

None.

## Known Stubs

None — no placeholder routes or empty customer data paths that block the plan goal. Sign-in routes are intentionally out of scope and documented as not part of the system yet.

## Threat Flags

None beyond the plan threat model (T-5-26, T-5-27, T-5-28 mitigated as specified).

## Verification

| Command | Result |
|---------|--------|
| `npm test -w @stallforge/customers` | pass |
| `npm run typecheck -w @stallforge/customers` | pass |
| `node --test packages/runtime/test/rbac/customer-session.test.mjs packages/runtime/test/rbac/authorize.test.mjs` | pass |
| `npm run lint` | pass |
| `npm run test:route-policy` | pass |
| `npm run test:e2e` | pass (includes customers e2e on PostgreSQL 18) |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| Hosted CI | NOT RUN |

## Self-Check: PASSED

- `plugins/customers/src/address.ts` FOUND
- `packages/runtime/src/rbac/customer-session.mjs` FOUND
- `packages/runtime/test/e2e/customers.e2e.test.mjs` FOUND
- `docs/plugins/customers.md` FOUND
- Commits `b7dc169`, `93b44b8`, `133421d`, `113df33` are ancestors of HEAD
