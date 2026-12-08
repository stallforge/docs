---
phase: 06-remaining-core-plugins-3b
plan: 22
subsystem: customer-accounts
tags: [customer-accounts, privacy, erasure, export, groups, deletion]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: customer-accounts package, support helpers, stubs (06-02); customers services and catalog events (06-11); orders list_by_customer (06-21)
provides:
  - Password-gated deletion request emitting customer.deletion_requested with email_hash
  - Idempotent privacy.erasure_requested handler that clears credentials, tokens and memberships
  - Self-service export bundle without credential fields
  - Staff customer-groups CRUD with batch membership deletes
affects: [privacy, storefront, admin, promotions]

actuals:
  tokens: 13414
  tasks: 3
  commits: 3
  plan_head_before: 8cb18bbb170a3655969009e6253c63ea7364ba9c
  plan_head_after: 591e7a2251581cd85e59381008af4b095d85924d

tech-stack:
  added: []
  patterns:
    - "Erasure reports completion on every delivery via ctx.plugin.name"
    - "deleteAll pages indexed filters at limit 50"
    - "Export reads only declared services plus own memberships"

key-files:
  created:
    - stallforge-monorepo/plugins/customer-accounts/src/privacy.ts
    - stallforge-monorepo/plugins/customer-accounts/src/groups.ts
    - stallforge-monorepo/plugins/customer-accounts/test/privacy.test.ts
    - stallforge-monorepo/plugins/customer-accounts/test/groups.test.ts
  modified:
    - stallforge-monorepo/plugins/customer-accounts/plugin.json
    - stallforge-monorepo/plugins/customer-accounts/public-fields.json
    - stallforge-monorepo/plugins/customer-accounts/src/index.ts
    - stallforge-monorepo/plugins/customer-accounts/src/support.ts
    - stallforge-monorepo/plugins/customer-accounts/test/contracts.test.ts
    - stallforge-monorepo/plugins/customer-accounts/test/stubs.ts
    - stallforge-monorepo/docs/plugins/customer-accounts.md

key-decisions:
  - "Stub list_by_customer answers support __sequence pages for multi-page export tests"
  - "Group policy 403 enforcement left to route-policy CI; tests assert the manifest"

patterns-established:
  - "Customer id on customer routes only from request.actor.id; staff group routes take path/body ids"
  - "email_hash is sha256 of lowercased trimmed email and is ignored by this plugin on erasure"

requirements-completed: [CUS-06, CUS-07]

coverage:
  - id: D1
    description: Password-gated deletion request emits customer.deletion_requested with email_hash once
    requirement: CUS-06
    verification:
      - kind: unit
        ref: "plugins/customer-accounts/test/privacy.test.ts#requestDeletion emits customer.deletion_requested with email_hash once"
        status: pass
      - kind: unit
        ref: "plugins/customer-accounts/test/contracts.test.ts#event catalog holds deletion and erasure events with optional email_hash"
        status: pass
    human_judgment: false
  - id: D2
    description: Erasure deletes credentials, tokens and memberships idempotently and emits privacy.erasure_completed each delivery
    requirement: CUS-06
    verification:
      - kind: unit
        ref: "plugins/customer-accounts/test/privacy.test.ts#privacy.erasure_requested deletes credentials and tokens idempotently"
        status: pass
      - kind: unit
        ref: "plugins/customer-accounts/test/privacy.test.ts#erasure removes only the erased customer memberships"
        status: pass
    human_judgment: false
  - id: D3
    description: Self-service export bundle has no credential keys and never another customer's data
    requirement: CUS-06
    verification:
      - kind: unit
        ref: "plugins/customer-accounts/test/privacy.test.ts#exportMyData returns only the actor bundle without credential fields"
        status: pass
      - kind: unit
        ref: "plugins/customer-accounts/test/privacy.test.ts#exportMyData sets orders_truncated after twenty pages"
        status: pass
    human_judgment: false
  - id: D4
    description: Staff manage groups and members; large group delete clears all memberships
    requirement: CUS-07
    verification:
      - kind: unit
        ref: "plugins/customer-accounts/test/groups.test.ts#deleteGroup removes more than 50 memberships"
        status: pass
      - kind: other
        ref: "npm run test:route-policy"
        status: pass
    human_judgment: false

duration: 45min
completed: 2026-12-08
status: complete
---

# Phase 06 Plan 22: Customer accounts privacy and groups Summary

**Password-gated deletion, event-driven own-table erasure, self-service export, and staff customer groups at 0.1.0**

## Performance

- **Duration:** 45 min
- **Started:** 2026-12-07T23:53:09Z
- **Completed:** 2026-12-08T00:37:51Z
- **Tasks:** 3
- **Files modified:** 11

## Accomplishments

- Deletion request requires the password, emits `customer.deletion_requested` with `email_hash` once, and stays idempotent on repeat
- `privacy.erasure_requested` clears this plugin's credentials, tokens and memberships, revokes sessions, and emits `privacy.erasure_completed` on every delivery
- Operators manage groups through `customer-groups:read|write` routes; deleting a group with 120 members leaves no orphan memberships
- Customers export their own profile, addresses, orders (paged), groups and account dates without credential fields

## Task Commits

1. **Task 1: Deletion request to erasure completion** - `18e8fd0` (feat)
2. **Task 2: Customer groups and membership erasure** - `ed6c1cc` (feat)
3. **Task 3: Data export, docs and full CI** - `591e7a2` (feat)

## Files Created/Modified

- `plugins/customer-accounts/src/privacy.ts` - deletion request, erasure subscriber, export
- `plugins/customer-accounts/src/groups.ts` - group and membership staff routes
- `plugins/customer-accounts/plugin.json` - tables, routes, events, policies (version stays 0.1.0)
- `plugins/customer-accounts/test/privacy.test.ts` / `groups.test.ts` - behavior coverage
- `docs/plugins/customer-accounts.md` - deletion, erasure, export and groups

## Decisions Made

- Stub `list_by_customer` answers accept `__sequence` pages so export can assert multi-page and truncation behavior
- Group 403 permission behavior is asserted via manifest + `test:route-policy`; the testkit has no permission matrix

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Stub multi-page answers for export tests**
- **Found during:** Task 3
- **Issue:** Static canned stub answers could not return two different order pages
- **Fix:** `stubs.ts` `recordCall` honors `answer.__sequence` page arrays
- **Files modified:** `plugins/customer-accounts/test/stubs.ts`
- **Verification:** export tests pass with two pages and truncation
- **Committed in:** `591e7a2`

**2. [Rule 1 - Bug] TypeScript Plain spread and audit shape**
- **Found during:** Task 2
- **Issue:** Spreading `Plain` failed typecheck; audit stores `target` under `details`
- **Fix:** Concrete `groupView` return type; audit assert reads `details.target`
- **Files modified:** `plugins/customer-accounts/src/groups.ts`, `test/groups.test.ts`
- **Verification:** typecheck and groups tests pass
- **Committed in:** `ed6c1cc`

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 bug)
**Impact on plan:** Required for correct tests and typecheck. No scope creep.

## Issues Encountered

- First `npm run ci:local` run failed `act:typecheck` with `npm ci` network `ETIMEDOUT` inside act. Native `npm run typecheck` was green. Retry of `ci:local` passed 13/13 with `failed=0`.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- CUS-06 and CUS-07 delivered for customer-accounts
- Open Phase 06 plans remain: 06-06, 06-13, 06-14

## Self-Check: PASSED

- Created files present: privacy.ts, groups.ts, privacy.test.ts, groups.test.ts, SUMMARY
- Commits on active-dev: `18e8fd0`, `ed6c1cc`, `591e7a2` are ancestors of HEAD
- `ci:local` passed=13 failed=0 (retry)

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-08*
