# 03-11 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `4bd65ed` (migration/bundle/instance), `41e7125` (list/order/tables/settings), `d856198` (registry/routes/boot), `a9744ee` (lifecycle/assembly), `df2d4c1` (changelog). Head after plan: `df2d4c1`. Paths: `packages/runtime`. Git at monorepo root.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| `prepareSystemStore` → `{ store }` | match |
| `createAudit` `record` / `recordNow` / `list` / `close` | match |
| `tx.get` / `tx.all` / `tx.run` / `tx.afterCommit`; `store.transaction` | match |
| `newId` / `nowIso`; `runMigrations` with `{ id, name, sql }` and `plugin:<name>` namespace | match |
| `findDialectProblems`; vault `get`; settings `get`; `pluginSecretEnvName` / `derivePaths` | match |
| `CORE_POLICIES` / `createPolicies` / `register` with `RbacError` `rbac_exists` | match |
| `defineRoute` / `HttpError` / `makeLayer` / `call`; `silentLogger` / `EXIT` | match |
| SDK: `SDK_VERSION`, `buildFacade`, `assertPlain`, `createLoopbackTransport`, `scan`, `formatFinding`, `resolveLimits`, `normalizeRouteAnswer` | match |
| Package version | left at 0.1.0 (Changesets); changelog under Unreleased |
| No new npm packages | match |

## Built

- `migrations/core/0040_loader.sql`: `plugin_registry`, `plugin_approvals`, `plugin_declarations`
- `src/loader/{result,bundle,instance,list,order,tables,settings-check,registry,routes,boot,lifecycle,index}.mjs`
- Tests: `test/loader/{helpers,bundle,bundle-audit,instance,list,order,tables,settings-check,registry,boot,lifecycle,boundaries,accessors}.test.mjs`
- `tools/check-routes.mjs`: allowlist `src/loader/routes.mjs` for dynamic `defineRoute` from manifests
- Changelog Unreleased line for the plugin loader

## Red then green (adapted from working reference)

Adapted working reference under `/home/mrjarvis698/runtime/src/loader/` (no git history merge). Failures on first monorepo run:

- `instance.mjs` imported `../guard/index.mjs` (later plan); replaced `callHandler` with the timeout-guard-only path from the plan draft.
- `boot.mjs` imported `../kernel/image-pins.mjs` and scan `profile`; removed both (not in this stage).
- `bundle-audit` spawn check referenced `src/plugin-admin` and `src/http/swap.mjs`; narrowed to `src/loader` only.
- Biome: unused `pluginSource` import in `boot.test.mjs`; format `dispose` string in `lifecycle.test.mjs`.

## Mutations

Not re-run in monorepo (evidence from polyrepo summary retained as reference): bundle length-only, skip audit on denial, drop `load=` query, drop realpath in list, remove topo name tie-break, ignore dropped column, skip dependency state in qualify, remove `releaseClaims` from settle (gap noted there).

## Changes vs drafted / polyrepo reference

- Paths → `packages/runtime`; git at monorepo root; workspace `#contracts` / `#sdk` imports unchanged in form
- No image pin check / database-driver scan profile (land with later plans)
- No `DATABASE_CALL_DEFAULT_MS` / guard module wiring in `callHandler`
- Kept database-plugin must be `trust official` refuse from reference (harmless; suite green)
- `createLoader` also exposes `manifestOf` / `bundleOf` / `activate` (reference surface; accessors test covers the first two)
- Postgres tables test not copied (no postgres backend in this stage)

## Final exports (vs Interfaces provided)

Match Interfaces provided for `createLoader`, `createPluginBoot`, `createInstances`, `createPluginRegistry`, bundle helpers, tables, routes, list, order, settings-check, closed-list codes and audit actions. Extra: `manifestOf`, `bundleOf`, `activate` on the assembled loader.

## Assembly wiring still required

Call `loadAll` after migrations and policy seeding; pass `getStage`, `paths`, `policies`, `vault`, `settings`, `audit`; call `routes()` before the route layer builds; add `loader.close` as the last shutdown hook before the store closes; on `BootAbortError` print and exit with `exitCode`.

## Seams for later plans

`guard` (breaker), `invoke` / host areas, `onDetached`, `timerCount`, approval `suite_passed` / `recordApproval`, image pins, scan profile for database drivers.

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | — |
| check:deps / check:sqlite-api / check:routes / check:boundaries | pass (10 routes) | — |
| `npm test` / explicit find for Node 24 | 259 pass | 259 pass |

## ci-local.sh

| Step | Result |
|---|---|
| biome / sweep:preflight | PASS |
| actionlint / zizmor | ran (or skipped per machine; see run log) |
| act:lint / typecheck | see failed jobs below |
| act:unit / contract / route-policy | FAIL — local `act` rejects `setup-node` `runs.using: node24` |
| act:import-boundary / conformance-sqlite / conformance-pg18 | PASS |
| sweep:leak-check | PASS |
| summary | `passed=8 failed=5 not-run=0` (wrapper exit masked by `| tail`) |

## NOT RUN

- Name gate beyond `brand:check` / `plan-ids:check`: no separate name-gate script
- Money spot-check: no money changes; record only
- Postgres loader tables test (no backend yet)
- npm publish
- Full green `act` jobs that need a newer act / Node 24-capable runner image (local act limitation)

## Open questions

- None blocking the next plan.
