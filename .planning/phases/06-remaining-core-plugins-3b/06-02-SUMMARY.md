---
phase: 06-remaining-core-plugins-3b
plan: 02
subsystem: customer-accounts
tags: [customer-accounts, sessions, argon2id, password-reset, verification, cart-merge, tokens]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: cart merge_cart (06-00), notification queue_notification (06-04), SDK password and customer session methods (06-10), customers 0.2.0 services (06-11), orders 0.2.0 customer services (06-21)
provides:
  - New @stallforge/customer-accounts plugin with register, sign-in, verification, reset, profile, addresses, orders, claim and cart merge
  - Host-issued HttpOnly SameSite=Lax customer session cookie flow
  - Hashed one-time tokens with redactable notification delivery and prune job
affects: [06-22, storefront, customer-accounts]

actuals:
  tokens: 72142
  tasks: 3
  commits: 3
  plan_head_before: 9957bfc433a2577e60a9c4fc4e5fa641bda67195
  plan_head_after: f7e308b417099f510891994bc7e827cd80bc1891

tech-stack:
  added: []
  patterns:
    - "Uniform register 202 for new and existing emails; credentials created only for new customers"
    - "Host builds session cookies; plugin copies set_cookie/clear_cookie only"
    - "Raw tokens only in queue_notification vars with redactable_fields and redact_after"
    - "Guest cart merge on sign-in never fails the session"

key-files:
  created:
    - stallforge-monorepo/plugins/customer-accounts/plugin.json
    - stallforge-monorepo/plugins/customer-accounts/src/index.ts
    - stallforge-monorepo/plugins/customer-accounts/src/support.ts
    - stallforge-monorepo/plugins/customer-accounts/src/auth.ts
    - stallforge-monorepo/plugins/customer-accounts/src/tokens.ts
    - stallforge-monorepo/plugins/customer-accounts/src/profile.ts
    - stallforge-monorepo/plugins/customer-accounts/test/contracts.test.ts
    - stallforge-monorepo/plugins/customer-accounts/test/auth.test.ts
    - stallforge-monorepo/plugins/customer-accounts/test/tokens.test.ts
    - stallforge-monorepo/plugins/customer-accounts/test/profile.test.ts
    - stallforge-monorepo/docs/plugins/customer-accounts.md
  modified:
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "SDK range set to ^0.4.0 to match the shipped SDK package version"
  - "recentlyIssued ignores already-expired unused tokens so a new reset can issue after expiry without waiting out the 60s throttle window"

patterns-established:
  - "Stub plugins built from real dependency manifests via makePluginDir with call recording"
  - "Customer policy routes always take customer_id from request.actor.id"

requirements-completed: [CUS-01, CUS-02, CUS-03, CUS-04, CUS-05, COR-24]

coverage:
  - id: D1
    description: Register and sign-in with host-issued HttpOnly SameSite=Lax cookie, lockout and verification gate
    requirement: CUS-04
    verification:
      - kind: unit
        ref: "plugins/customer-accounts/test/auth.test.ts#sign-in happy path returns the customer and a host-issued HttpOnly SameSite=Lax cookie"
        status: pass
      - kind: unit
        ref: "plugins/customer-accounts/test/contracts.test.ts#SDK METHODS include password and customer session methods"
        status: pass
    human_judgment: false
  - id: D2
    description: Password reset and email verification with hashed tokens and redactable notification delivery
    requirement: CUS-03
    verification:
      - kind: unit
        ref: "plugins/customer-accounts/test/tokens.test.ts#resetPassword updates the hash, verifies email, revokes sessions, and refuses reuse"
        status: pass
      - kind: unit
        ref: "plugins/customer-accounts/test/tokens.test.ts#reset tokens are stored hashed, never appear in events or audit, and expire unused peers"
        status: pass
    human_judgment: false
  - id: D3
    description: Profile, addresses, order history, guest-order claim after verification, sign-out and guest cart merge
    requirement: CUS-01
    verification:
      - kind: unit
        ref: "plugins/customer-accounts/test/profile.test.ts#addresses pass through the actor id and cross-customer ids are not found"
        status: pass
      - kind: unit
        ref: "plugins/customer-accounts/test/profile.test.ts#claimGuestOrders requires a verified email regardless of the sign-in setting"
        status: pass
      - kind: unit
        ref: "plugins/customer-accounts/test/profile.test.ts#sign-in merges a guest cart and keeps the cookie when merge fails"
        status: pass
    human_judgment: false

duration: 47min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 02: Customer Accounts Auth and Profile Summary

**Shipped `@stallforge/customer-accounts` with register/sign-in (host cookie), verification and reset tokens, profile/address/order self-service, guest-order claim, and guest-cart merge on sign-in.**

## Performance

- **Duration:** about 47 min
- **Started:** 2026-12-07T21:02:21Z
- **Completed:** 2026-12-07T21:49:27Z
- **Tasks:** 3 of 3
- **Files modified:** 18

## Accomplishments

- New workspace plugin with credentials and token tables; passwords only through SDK crypto methods; sessions only through host issue/revoke
- Uniform register 202, lockout, verification gate, one-time hashed reset/verify tokens queued as redactable notification vars
- Customer-policy profile, addresses, orders, claim, sign-out, and non-failing guest cart merge on sign-in; docs page linked from docs index

## Task Commits

1. **Task 1: Register and sign in end to end** - `cf84a64` (feat)
2. **Task 2: Email verification, password reset, token store** - `7758846` (feat)
3. **Task 3: Profile, addresses, orders, claim, cart merge and docs** - `f7e308b` (feat)

## Files Created/Modified

- `plugins/customer-accounts/` - package, manifest, auth/tokens/profile sources, stubs and tests
- `docs/plugins/customer-accounts.md` - plugin docs
- `docs/index.md` - link to the new page
- `package-lock.json` - workspace entry

## Decisions Made

- Used SDK range `^0.4.0` (shipped package version), not the draft `^0.4.1`
- `recentlyIssued` skips expired unused tokens so a new reset can issue after expiry

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Correctness] recentlyIssued ignores expired unused tokens**
- **Found during:** Task 2
- **Issue:** After a short-lived token expired, the 60-second throttle still treated `expires_at - ttl_ms` as recent when ttl was tiny or when ttl settings changed, blocking a legitimate second reset mail
- **Fix:** Require `expires_at` still in the future before counting a token toward the throttle
- **Files modified:** `plugins/customer-accounts/src/tokens.ts`
- **Commit:** `7758846`

**Total deviations:** 1 auto-fixed (Rule 2)
**Impact on plan:** Necessary for correct throttle behavior; no scope creep

## Issues Encountered

- `stallforge validate` reports unused-capability warnings because the scanner does not see SDK calls made through the local `sdkOf` cast helper. Validate still exits 0. No image-plugin pin change (database-postgres bundle untouched).

## Test Results

| Check | Result |
| --- | --- |
| `npm test -w @stallforge/customer-accounts` | pass (29 tests) |
| `npm run typecheck -w @stallforge/customer-accounts` | pass |
| `npm run lint -w @stallforge/customer-accounts` | pass |
| `npm run validate -w @stallforge/customer-accounts` | pass (6 unused-capability warnings) |
| `npm run test:import-boundary` | pass |
| `npm run test:route-policy` | pass |
| `npm run plan-ids:check -w @stallforge/customer-accounts` | pass |
| `npm run docs:check` | pass |
| `npm run ci:local` | pass (13/13, 0 not-run) |

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

CUS-06/CUS-07 (groups, export, deletion/erasure) remain for plan 06-22 on this package. Storefront link pages for verify/reset belong to Phase 7.

## Self-Check: PASSED

- FOUND: `plugins/customer-accounts/plugin.json`, `src/auth.ts`, `src/tokens.ts`, `src/profile.ts`, `docs/plugins/customer-accounts.md`
- FOUND commits: `cf84a64`, `7758846`, `f7e308b` ancestors of HEAD

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-07*
