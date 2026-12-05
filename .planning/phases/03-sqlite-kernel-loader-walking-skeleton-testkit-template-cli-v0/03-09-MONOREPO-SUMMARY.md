# 03-09 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `9955fa3` (resolver/cache/authorizer), `f47ffc5` (roles/actors/policies), `953d3da` (api-keys/write-buffer/assembly), `aa57707` (changelog). Head after plan: `aa57707`. Paths: `packages/runtime`. Git at monorepo root.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| `prepareSystemStore` → `{ store }` | match |
| `createAudit` `record(tx, entry)` / `close` | match |
| `tx.run` → `{ changes }`; `tx.get` / `tx.all`; `tx.afterCommit` | match |
| `newId` / `nowIso` | match |
| `randomToken` / `hashToken` / `tokenMatches` (tagged `sha256:`) | match |
| `grantsAllow` / layer `authorize` / `actor.superuser` | match |
| `makeLayer(routes, options)` / `call` / `defineRoute` | match |
| Cache slot shape `get`/`set`/`delete`/`clear`, codes `bad_input` / `payload_too_large` | match |
| Package version | left at 0.1.0 (Changesets); changelog under Unreleased |
| No new npm packages | match |

## Built

- `migrations/core/0030_rbac.sql`: actors, roles, role_policies, policy_registry, assignments, api_keys, rbac_state
- `src/cache/{memory-cache,write-buffer}.mjs`
- `src/rbac/{errors,policy,resolver,authorize,roles,actors,policies,api-keys,index}.mjs`
- Tests: `test/rbac/{helpers,authorize,rbac,api-keys}.test.mjs`, `test/cache/{memory-cache,write-buffer}.test.mjs`
- Changelog Unreleased line for access control

## Red then green

- Task 1: `ERR_MODULE_NOT_FOUND` (`src/cache/memory-cache.mjs`); green after migration + five modules
- Task 2: missing `roles.mjs`; green after errors/roles/actors/policies
- Task 3: missing `index.mjs`; green after write-buffer/api-keys/assembly

## Mutations (restored after each)

| Mutation | Named test | Result |
|---|---|---|
| Remove generation from cache key | bumped/generation | fail |
| Tenant entry covers every tenant | scope | fail |
| Remove eviction loop in `set` | byte budget | fail |
| Remove `assertNotLastSuperuser` from `revokeAssignment` | last superuser | fail |
| Remove `bump` from `roles.update` | role updates | fail |
| Allow superuser role on team | superuser role | fail |
| Store raw API-key secret | shown once / dump | fail |
| Drop `revoked_at` check in authenticate | shown once / revoke | fail |
| Register buffer kind without `lowValue` | low value kinds | fail |

## Changes to drafted code / monorepo deltas

- Paths → `packages/runtime`; git at monorepo root; changelog under Unreleased
- `test/rbac/rbac.test.mjs`: increment counter outside the create call (Biome `noAssignInExpressions`)
- `src/cache/write-buffer.mjs`: create pending map without assignment-in-expression (Biome)
- `UNTESTED DRAFT` markers stripped after green; Biome format on drafted files

## Final exports (vs Interfaces)

Match Interfaces provided. `createRbac` also exposes `store`, `resolver`, `cache`, `buffer`, `tx`.

## Assembly wiring still required

Seed via `rbac.tx` + `seedCore` / `syncGeneration`; layer `authorize` + `withPermissions(chain(session, authenticateApiKey))`; identity `beforeDisable` / `afterCreate`; first-superuser assign; register policies; `rbac.close()` on shutdown.

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | (suite via npm test) |
| check:deps / check:sqlite-api / check:routes / check:boundaries | pass | — |
| `npm test` (runtime) | 172 pass | 172 pass |
| `check:routes` | 10 routes | — |

## ci-local.sh

| Step | Result |
|---|---|
| biome | PASS |
| sweep:preflight | PASS |
| actionlint | NOT RUN (not installed) |
| zizmor | NOT RUN (not installed) |
| act | NOT RUN (not installed) |

Script reported `passed=2 failed=0 not-run=3` (exit 0 on this machine).

## NOT RUN

- actionlint, zizmor, act (not installed)
- Name gate beyond `brand:check` / `plan-ids:check`: no separate name-gate script
- Money spot-check: no money spot-check tool in this plan's gate (record only)

## Open questions

- None blocking the next plan.
