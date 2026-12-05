# Plan 03-11 Summary

**Completed:** 2026-12-02
**Status:** done locally (committed on active-dev in `runtime`; not pushed)

## Built

Plugin loader in `runtime`: migration `0040_loader.sql`; folder checks (`bundle`, `result`); live instances with audited capability denials; plugin list, topo order, derived tables, settings checks; registry, routes, boot pipeline; lifecycle (deactivate / reactivate / enable / disable / close); assembly `createLoader`; boundary test.

## Red then green

- Task 1: missing `bundle.mjs` / `instance.mjs` / migration; green after those three modules plus `result.mjs`.
- Task 2: missing `list` / `order` / `tables` / `settings-check`; green after the four modules.
- Task 3: missing `registry` / `routes` / `boot` (and `createLoader` via helpers); green after those plus `index` / `lifecycle` (helpers import `createLoader`).
- Task 4: lifecycle and boundary tests green against the already-landed assembly.

## Mutations

| Mutation | Result |
|---|---|
| Bundle check compares length only (hash ignored) | Same-length content change accepted; good code refuses `bundle_hash_mismatch`. Drafted append test still fails on length alone. |
| Skip audit write in denial path | Tracer audit assertion fails. |
| Remove `load=` from import URL | Fresh-instance test fails. |
| Drop realpath check in list reader | Symbolic-link escape test fails. |
| Remove name tie-break in `topoSort` | Tie / stable-order tests fail. |
| Ignore dropped column in `deriveSteps` | Dropped-column refusal test fails. |
| Skip dependency state check in `qualify` | Cascade test still passed (inactive dependency also enforced in `start`). |
| Remove `releaseClaims` from `settle` | Exclusive-slot test still passed; gap noted (holder can keep claim after refusal). |

## Changes to drafted code

- TypeScript 7 checkJs: `types/*-shim.d.ts` and `tsconfig` `paths` for `#sdk`, `#sdk/scan`, `#sdk/host-contract`, contracts validate/sdk-range (sibling sources otherwise fail checkJs). JSDoc on `park`, `createInstances`, `recordApproval`, error narrowing in bundle/instance/tables/boot/lifecycle/list.
- `list.mjs`: `forEach` callbacks must not return values (Biome `useIterableCallbackReturn`); rewrote early exits as `bad(...); return`.
- `tools/check-routes.mjs`: allowlist `src/loader/routes.mjs` so dynamic `defineRoute` for plugin manifests does not fail the static route check (policies still come from each plugin’s manifest).
- Task 3 landed `index.mjs` and `lifecycle.mjs` early because `test/loader/helpers.mjs` imports `createLoader`.

## Assumptions

1. Store/migrate/audit/vault/settings/policies/http/log/exit names match; audit/vault/settings are factories (`createAudit` / `createVault` / `createSettings`) exposing `record`/`recordNow`/`list` and `get`.
2. SDK root exports `SDK_VERSION`, `buildFacade`, `assertPlain`, `createLoopbackTransport`; scan and host-contract match. Types file omitted those helpers; shims cover checkJs.
3–14. Manifest fields, list shape, bundle layouts, restart notice, image/official approval, routes at `/plugins/<name>`, seams (`invoke`, `guard`, `onDetached`, `timerCount`), DDL contract, dormancy-at-boot, exclusive slots, `scanBundle` ownership: confirmed by green suite.

## Final exports

Match “Interfaces provided” for `createLoader`, `createPluginBoot`, `createInstances`, `createPluginRegistry`, `bundle` helpers, `tables`, `routes`, `list`, `order`, `settings-check`, closed-list codes and audit actions. No intentional surface difference beyond optional JSDoc.

## Assembly wiring (next plans)

Call `loadAll` after migrations and policy seeding; pass `getStage`, `paths`, `policies`, `vault`, `settings`, `audit`; call `routes()` before the route layer builds; add `loader.close` as the last shutdown hook before the store closes; on `BootAbortError` print and exit with `exitCode`.

## Seams for later plans

`guard` (breaker), `invoke` / host areas, `onDetached`, `timerCount`, approval plan’s `suite_passed` / `recordApproval`.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | (suite) |
| check:deps / sqlite-api / routes / boundaries | pass | — |
| `npm test` | 262 pass | 262 pass |

## NOT RUN

- Push of runtime commits (plan: do not push unless owner approved for this repository).
- Remote CI.

## Open owner actions

- Push runtime `active-dev` when ready.
- Review exclusive-slot claim release after refusal (mutation B gap).
- Confirm image/`official` implicit approval remains acceptable.
