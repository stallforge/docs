---
phase: 06-remaining-core-plugins-3b
plan: 10
subsystem: sdk-auth-sessions
tags: [sdk, crypto, argon2id, scrypt, sessions, customer-policy, cors, manifest, route-layer]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: publishable gate, key/host store resolution, customer session cookie helpers, password hashing primitives, plugin loader and route layer
provides:
  - Accepted RFCs 0010 (SDK password methods) and 0011 (customer sessions and customer route policy)
  - SDK crypto.password_hash and crypto.password_verify under capability crypto:use (Argon2id-only new hashes, scrypt fallback verify with needs_rehash)
  - VoidInput TypeScript contract fix in @stallforge/contracts (document_type and document_id required, reason optional)
  - Store-scoped customer_sessions persistence (SHA-256 hash-only tokens, SQLite and PostgreSQL RLS migrations) and sessions:customer capability with sessions.issue_customer and sessions.revoke_customer
  - Manifest route policy "customer", publishable/customer credentials CORS flag, idempotency "none" for mutating routes, route-layer customer cookie authentication, and normalized request.actor
affects: [06-01, 06-02, customer-accounts, webhooks, storefront]

actuals:
  tokens: 36024
  tasks: 3
  commits: 4
  plan_head_before: 98fabde4049f255c57d7eba1493addb7b7644efd
  plan_head_after: e3419195d10018d5c7d0f64dbdd6bcfd526098c3

tech-stack:
  added: []
  patterns:
    - "Customer routes combine publishable key + exact Origin store resolution with store-scoped sf_sid HttpOnly SameSite=Lax session cookies and fail closed (403) without prepare"
    - "Non-gated routes preserve credentials: false on frozen route objects; defineRoute only forbids credentials === true on non-gated routes so stage restriction spreads work"
    - "SDK test host enforces fake-only password prefix ($fake-scrypt$) and normalized actor shape in callRoute while withholding cookie/authorization headers on real HTTP routes"

key-files:
  created:
    - stallforge-monorepo/packages/contracts/rfc/0010-sdk-password-methods.md
    - stallforge-monorepo/packages/contracts/rfc/0011-customer-sessions.md
    - stallforge-monorepo/packages/plugin-sdk/fixtures/types/numbers-void.ts
    - stallforge-monorepo/packages/runtime/migrations/core/0140_customer_sessions.sql
    - stallforge-monorepo/packages/runtime/migrations/postgres/0140_customer_sessions_scope.sql
    - stallforge-monorepo/packages/runtime/src/auth/customer-sessions.mjs
    - stallforge-monorepo/packages/runtime/src/host/sessions.mjs
    - stallforge-monorepo/packages/contracts/test/manifest-customer-policy.test.mjs
    - stallforge-monorepo/packages/runtime/test/rbac/customer-session.test.mjs
    - stallforge-monorepo/packages/runtime/test/auth/customer-sessions.test.mjs
    - stallforge-monorepo/packages/runtime/test/host/sessions-area.test.mjs
    - stallforge-monorepo/packages/runtime/test/http/customer-policy.test.mjs
    - stallforge-monorepo/packages/runtime/test/loader/customer-routes.test.mjs
    - stallforge-monorepo/packages/runtime/test/loader/registry-session-capability.test.mjs
    - stallforge-monorepo/.changeset/sdk-customer-surface.md
  modified:
    - stallforge-monorepo/packages/contracts/types/numbers.d.ts
    - stallforge-monorepo/packages/contracts/schemas/plugin-manifest.schema.json
    - stallforge-monorepo/packages/contracts/types/manifest.d.ts
    - stallforge-monorepo/packages/contracts/src/manifest/validate.mjs
    - stallforge-monorepo/packages/contracts/public-surface.json
    - stallforge-monorepo/packages/plugin-sdk/src/surface.mjs
    - stallforge-monorepo/packages/plugin-sdk/src/facade.mjs
    - stallforge-monorepo/packages/plugin-sdk/src/host-contract.mjs
    - stallforge-monorepo/packages/plugin-sdk/src/host-fake.mjs
    - stallforge-monorepo/packages/plugin-sdk/types/sdk.d.ts
    - stallforge-monorepo/packages/plugin-sdk/types/host-contract.d.ts
    - stallforge-monorepo/packages/runtime/src/host/areas.mjs
    - stallforge-monorepo/packages/runtime/src/rbac/customer-session.mjs
    - stallforge-monorepo/packages/runtime/src/kernel/services.mjs
    - stallforge-monorepo/packages/runtime/src/kernel/assemble.mjs
    - stallforge-monorepo/packages/runtime/src/http/route.mjs
    - stallforge-monorepo/packages/runtime/src/http/layer.mjs
    - stallforge-monorepo/packages/runtime/src/http/publishable.mjs
    - stallforge-monorepo/packages/runtime/src/loader/routes.mjs
    - stallforge-monorepo/packages/runtime/src/loader/boot.mjs
    - stallforge-monorepo/packages/runtime/tools/check-routes.mjs
    - stallforge-monorepo/packages/runtime/docs/host-areas.md
    - stallforge-monorepo/docs/concepts.md

key-decisions:
  - "Accepted RFCs 0010 and 0011 on 2026-12-07 per pre-approved plan decision"
  - "customer_sessions authenticates only { type: 'customer', id, sessionId } within the admitted tenant/store; staff tokens never satisfy customer routes and customer cookies never satisfy staff routes"
  - "Route layer treats customer routes as non-public in conclude() so responses always emit cache-control: no-store"
  - "defineRoute rejects credentials === true on non-gated routes (matching embed) so restrictToStages spreads of non-gated routes preserving credentials: false succeed"

patterns-established:
  - "Gated routes (publishable || customer) share publishableGate preparation, public_fields filtering, and rate limiting while caching stays restricted to non-embed publishable GET routes"
  - "Mutating routes can opt out of idempotency replay via idempotency: 'none' so Set-Cookie responses from sign-in/sign-out reach callers verbatim"

requirements-completed: []

duration: 46min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 10: SDK Password Methods and Customer Sessions Summary

**Accepted RFCs 0010 and 0011 and shipped `crypto.password_hash`/`password_verify`, store-scoped `customer_sessions` with `sessions.issue_customer`/`revoke_customer`, and the manifest `customer` route policy with `credentials` CORS, `idempotency: "none"`, and `request.actor`.**

## Performance

- **Duration:** ~46 min (including full `freeze:check` and `ci:local` runs across Node 26.13.0, Node 24.15.0, and PostgreSQL 18)
- **Completed:** 2026-12-07T11:44:09Z
- **Tasks:** 3 of 3
- **Files modified:** 43

## Accomplishments
- Published and accepted `packages/contracts/rfc/0010-sdk-password-methods.md` and `packages/contracts/rfc/0011-customer-sessions.md`; fixed `VoidInput` in `packages/contracts/types/numbers.d.ts` with a TypeScript fixture.
- Added `crypto.password_hash` and `crypto.password_verify` under `crypto:use` in both the real host (`packages/runtime/src/host/areas.mjs`) and the fake host (`packages/plugin-sdk/src/host-fake.mjs`), enforcing Argon2id-only new hashes (`unavailable` if Argon2 is missing), NFKC length bounds (12..128 hash, 1..1024 verify), non-throwing constant-cost verification (`needs_rehash: true` for scrypt), and secret-free error messages.
- Added SQLite + PostgreSQL RLS migrations (`0140_customer_sessions`), `createCustomerSessionStore` (`issue`, `resolve`, `authenticate`, `revokeSession`, `revokeCustomer`, `purge`, `clearCookie`), `createSessionsArea`, housekeeping purge wiring, and the `sessions:customer` capability (included in `capabilitiesHash`) for `sessions.issue_customer` and `sessions.revoke_customer`.
- Extended manifest validation, `defineRoute`, `createRouteLayer`, `createPublishableGate`, `buildRoutes`, `boot.mjs`, `check-routes.mjs`, and `normalizeRouteRequest` to support `policy: "customer"`, `credentials: true`, `idempotency: "none"`, credentialed CORS headers, `no-store` enforcement, fail-closed `403` without `prepare`, and normalized `request.actor` with lower-cased `headers['set-cookie']`.
- Updated `docs/concepts.md`, `packages/runtime/docs/host-areas.md`, `packages/contracts/public-surface.json`, and `.changeset/sdk-customer-surface.md`, and refreshed the monorepo `.trail` graph (`trail build`).

## Task Commits

Each task was committed atomically on `active-dev` with DCO sign-off and verified SSH signatures, then pushed to `origin/active-dev`:

1. **Task 1 (tracer): RFCs 0010 & 0011, crypto password methods, VoidInput fix** — `0aaca7e` (`feat(sdk): add crypto password methods and fix numbers void input`)
2. **Task 2: customer session store, migrations, `sessions:customer` capability & SDK area** — `3284cf0` (`feat(sessions): add customer session store and sessions sdk area`)
3. **Task 3: customer route policy, `request.actor`, credentials CORS, `idempotency: "none"`** — `3424e10` (`feat(http): add customer route policy, credentials flag, and route actor`)
4. **Task 3 follow-up fix: non-gated route spread compatibility** — `e341919` (`fix(http): allow spreading non-gated routes when defining routes`)

## Verification Results

| Check | Outcome | Notes |
| --- | --- | --- |
| `npm run test:contract` | Pass | All contract suites pass |
| `npm run test:route-policy` | Pass | 132 routes checked; all 12 route tests pass |
| `npm run test:import-boundary` | Pass | Boundaries, 8 recorded packages, plugin imports clean |
| `npm test -w @stallforge/contracts` | Pass | All tests pass including `manifest-customer-policy.test.mjs` |
| `npm test -w @stallforge/plugin-sdk` | Pass | 229/229 pass including `host-areas`, `host-contract`, and `gen-slot-suites --check` |
| `npm test -w @stallforge/runtime` | Pass | 805 pass, 0 fail, 159 skipped (`PG_PLUGIN_BUNDLE` / `PG_TEST_URL` unset on bare host) |
| `npm run test:two-tenant` | Not run (skipped) | 2/2 skipped on host (`PG_PLUGIN_BUNDLE` unset); two-tenant/PG conformance runs inside `act:conformance-pg18` |
| `npm run lint` / `typecheck` / `brand:check` / `plan-ids:check` / `docs:check` | Pass | Zero warnings, zero errors across all workspaces |
| `npm run freeze:check` | Pass (exit 0) | `READY TO FREEZE`; `tests-runtime`/`runtime-checks` report `NOT_RUN` due to PG-gated skips on bare host |
| `npm run ci:local` | Pass (exit 0, 13/13) | `actionlint`, `zizmor`, `biome`, `sweep:preflight`, `act:lint`, `act:typecheck`, `act:unit` (Node 26.13.0 & 24.15.0), `act:contract`, `act:route-policy`, `act:import-boundary`, `act:conformance-sqlite`, `act:conformance-pg18`, `sweep:leak-check` |
| `npx trail build` | Pass | 5,297 nodes / 15,772 edges rebuilt cleanly |

## Threat Mitigations Verified (`T-06-311` to `T-06-319`, `T-06-SC`)

- **T-06-311 / T-06-312:** Password hashing uses `hashPassword`/`verifyPassword` concurrency/memory caps and enforces 12..128 (hash) / 1..1024 (verify) lengths without logging or echoing secret values in error messages (`areas.test.mjs`).
- **T-06-313:** Customer tokens use 32 random bytes, store only tagged SHA-256 digests (`SELECT` proof in `customer-sessions.test.mjs`), verify with `timingSafeEqual`, and bind lookups to `(id, tenant_id, store_id)` with expiry and revocation checks.
- **T-06-314:** Explicit `route.policy?.customer === true` branch in `layer.mjs` runs `authenticateCustomer`, fails closed (`403`) without `prepare`, rejects staff Bearer tokens (`401`), and prevents customer cookies from satisfying staff routes (`customer-policy.test.mjs`).
- **T-06-315:** `idempotency: "none"` validated in schema and tested end-to-end in `customer-routes.test.mjs` proving `Set-Cookie` reaches the caller and zero `idempotency_keys` rows are written even when `Idempotency-Key` is sent.
- **T-06-316 / T-06-318:** `sf_sid` uses `SameSite=Lax; HttpOnly`; `access-control-allow-credentials: true` is emitted only on `customer` or `credentials: true` routes and only with exact allow-listed origins (`Vary: Origin`).
- **T-06-317:** `sessions:customer` capability is covered by `capabilitiesHash` (`registry-session-capability.test.mjs`), and every `issue_customer` / `revoke_customer` call records an audit row without tokens (`sessions-area.test.mjs`).
- **T-06-319:** Manifest validator refuses `cache` (`customer_no_cache`) and `embed` (`customer_no_embed`) on `customer` routes, refuses `credentials` + `cache` (`credentials_no_cache`), and `layer.mjs` forces `cache-control: no-store` on customer responses.
- **T-06-SC:** Zero new runtime dependencies added (`check:deps` passed with 8 recorded packages).

## Decisions Made

- Implemented per the pre-approved RFCs 0010 and 0011 and plan specification (`2026-12-07` owner approval recorded in plan frontmatter).

## Deviations from Plan

1. **Pre-approved RFC status:** Both `0010-sdk-password-methods.md` and `0011-customer-sessions.md` were written directly with `Status: accepted` (`Date: 2026-12-07`) per the `<required_owner_approval>` approval recorded in the plan instead of stopping at `draft`.
2. **[Rule 1 - Bug] Non-gated route spread fix (`e341919`):** Commit `3424e10` initially rejected `credentials !== undefined` on non-gated routes, causing `restrictToStages` (`packages/runtime/src/kernel/stage-routes.mjs`) to fail on `GET /metrics` when spreading a frozen route object (`credentials: false`) back into `defineRoute`. Changed the check in `packages/runtime/src/http/route.mjs` to `credentials === true && !gated` (matching `embed`) and added a spread regression test in `packages/runtime/test/http/route.test.mjs`.

## Issues Encountered

- First `npm run ci:local` run failed on `act:unit` (`ci/unit-2`, Node 24.15.0) due to a 1ms CPU jitter flake in pre-existing test `plugins/orders/test/lookup.test.ts` (`unknown-number and wrong-email timing spreads overlap`: `unknown={"min":249,"max":250}`, `wrong={"min":251,"max":252}`). `@stallforge/orders` passed 221/221 locally and a full re-run of `npm run ci:local` passed 13/13 checks with exit code 0.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- Unblocks `06-01` (outbound webhooks: `idempotency: "none"` / SDK surfaces ready as needed) and `06-02` (customer accounts plugin: password hashing, customer sessions, `policy: "customer"`, `credentials: true`, `request.actor`, and `Set-Cookie` route answers).

## Self-Check: PASSED

- Verified all created artifacts exist on disk and all four commits (`0aaca7e`, `3284cf0`, `3424e10`, `e341919`) are SSH-signed, DCO-signed, ancestors of `HEAD` on `active-dev`, and pushed to `origin/active-dev`.
