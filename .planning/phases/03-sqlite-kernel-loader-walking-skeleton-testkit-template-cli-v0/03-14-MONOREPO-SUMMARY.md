# 03-14 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `1fdf05d` (guard/extension), `40d798b` (approval/features), `f21d8e6` (boundaries/docs). Head after plan: `f21d8e6`. Paths: `packages/runtime`. Git at monorepo root.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Loader already has `deactivate` / `reactivate`, `recordApproval`, `approvalFor`, `capabilitiesHash`, scan refusals | match |
| Boot already refuses unreviewed and requires database trust `official` | match (no boot edit needed) |
| SDK `createGuard` / `#sdk/slot-suites` / `#sdk/host-contract` | match |
| Slot suite fixture lives in `packages/plugin-sdk/fixtures/slots/cache` | match; approval test reads that path (not a runtime copy) |
| Package version | left at 0.1.0 (Changesets) |
| No new npm packages | match |

## Built

- `src/guard/{index,loop-watch,timer-watch,audit-view}.mjs` — kernel guard, sampler, timer ALS watch, conformance audit view
- `src/kernel/extension.mjs` — default loader extension (guard, timers, breaker → deactivate, plugin/feature routes)
- `src/kernel/loader-adapter.mjs` — default `extension = createKernelExtension`
- `src/kernel/stage-routes.mjs` — setup paths for plugin list/approval/approve
- `src/plugin-admin/{approval,admin,plugins.routes}.mjs`
- `src/features/index.mjs`
- `src/commands/plugin.mjs` + `commands/index.mjs` registration
- `tools/check-boundaries.mjs` — production import rules, `checkCorePlugins`, `checkNoPluginNames` (also keeps later-safe createRouteLayer/pg rules from the working reference)
- `docs/trust-and-containment.md`; links from configuration and host-areas
- Tests: `test/guard/*`, `test/plugins/*`, `test/features/*`, `test/tools/boundaries.test.mjs`, `test/kernel/containment.test.mjs`

## Testing delta

- Approval suite fixture path points at workspace `plugin-sdk/fixtures/slots/cache` (polyrepo used `runtime/test/fixtures/...`)
- Trust doc omits image pin file wording (pins land in a later plan)
- Database-call exemption helper exists on the guard (reference); no separate database-calls test in this plan

## Red then green

Adapted working polyrepo modules into `packages/runtime`. First approval run failed on missing local fixture path; green after pointing at plugin-sdk fixtures. Full suite then green with default extension on every kernel host.

## Mutations

Not re-run as separate mutation commits in the monorepo pass; behaviour matches the polyrepo summary mutation table (domain codes, sampler blame, timers.runAs, reset, capability compare, suite run, denied audit, command compare-before-write, database trust, boundary RULES, checkCorePlugins).

## Changes vs plan drafts

- Guard accepts optional `exempt` (database plugins skip breaker); used by the extension
- Boundary tool includes createRouteLayer/startServer and session-lock/pg rules beyond the two RULES in the plan edit block (needed by the planted boundary tests)
- Approval fixture URL uses monorepo plugin-sdk path

## Final exports

Match the interfaces table for guard, loop-watch, timer-watch, audit-view, extension (with routes), approval service, plugin admin, plugin routes, feature registry, plugin command, boundary tool. Boot database-trust check already present from earlier work.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | — |
| check:deps / sqlite-api / routes / boundaries | pass | sqlite-api pass |
| `npm test -w @stallforge/runtime` | 407 pass | 407 pass |

## NOT RUN

- Remote CI (local gate only).
- `scripts/ci-local.sh` / `act` (dirty local edits exist on `ci.yml` / `ci-local.sh` and were left unstaged; full act gate not claimed).
- npm publish (owner must ask).
- Windows-only paths (not applicable on Linux).

## Gaps for the next plan (03-15)

- SDK features client method
- Enable/disable management routes
- `allow_unreviewed_plugins` and child-process path
- Doctor lines for unavailable child-process path
- Image plugin hash pins
- Health-check wiring for infinite synchronous loops
