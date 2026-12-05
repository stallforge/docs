# Plan 03-09 Summary

**Completed:** 2026-12-02
**Status:** done (committed and pushed on active-dev)

## Built

RBAC and cache: migration `0030_rbac.sql`; policy matching; generation-based grant resolver; deny-by-default authorizer; roles/actors/policies with last-superuser guard; API keys; `createRbac` assembly; bounded memory cache (cache-slot shape); write buffer for low-value data.

## Assumptions checked

1. Layer `authorize` / `grantsAllow` / `actor.superuser`, `prepareSystemStore`, tokens, audit, `afterCommit`, helpers match.
2. Cache slot handlers match contracts shape (`get`/`set`/`delete`/`clear`, `bad_input` / `payload_too_large`).

## Red then green

- Task 1: missing `memory-cache.mjs` / modules; green after migration + five modules.
- Task 2: missing `roles.mjs`; green after errors/roles/actors/policies.
- Task 3: missing `index.mjs`; green after write-buffer/api-keys/assembly.

## Mutations (restored after each)

| Mutation | Result |
|---|---|
| Remove generation from cache key | invalidation test fails |
| Tenant entry covers every tenant | scope test fails |
| Remove eviction loop in `set` | byte-budget test fails |
| Remove `assertNotLastSuperuser` from `revokeAssignment` | last-superuser test fails |
| Remove `bump` from `roles.update` | update/effect test fails |
| Allow superuser role on team | staff-only test fails |
| Store raw API-key secret | dump assertion fails |
| Drop `revoked_at` check in authenticate | revoke assertions fail |
| Register buffer kind without `lowValue` | buffer Test 1 fails |

## Changes to drafted code

- JSDoc / signature reshapes for checkJs (`actors`/`policies` options objects, `authorize` actor shape, `scopeKeyOf` string ids, write-buffer `onError`/`timer`, api-keys `expiresAt`, index flush cast).
- `write-buffer.mjs`: avoid assignment-in-expression when creating a pending map (Biome).
- `rbac.test.mjs`: increment counter outside the create call (Biome).

## Final exports

Match “Interfaces provided”. `createRbac` also exposes `store`, `resolver`, `cache`, `buffer`, `tx`.

## Assembly wiring still required

Seed via `rbac.tx` + `seedCore` / `syncGeneration`; layer `authorize` + `withPermissions(chain(session, authenticateApiKey))`; identity `beforeDisable` / `afterCreate`; first-superuser assign; register policies; `rbac.close()` on shutdown.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids / check:* | pass | (full test) |
| `npm test` | 179 pass | 179 pass |

## NOT RUN

- Nothing for this plan’s automated gates.

## Open questions

- None blocking the next plan.
