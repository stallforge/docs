# 03-03 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `5f5cc92` (host contract/guard), `afa1a3f` (scan/loader), `98a6945` (conformance cases), `f3f5b53` (exports/types/surface), `6f06bc5` (contracts surface). Head after plan: `6f06bc5`.

## Built

- `packages/plugin-sdk/src/{limits,guard,host-contract,scan}.mjs`
- `packages/plugin-sdk/src/conformance/*` (helpers, cases-guard/core/io, index, testkit-adapter)
- Fake host: `createGuard`, `callRoute`, `state`, dispose cap from `HOST_LIMITS`
- Loader scans entry before slot claim; activate under guard; refuse `precondition_failed`
- Subpath exports: `host-contract`, `conformance`, `scan`, `slot-suites`, `testkit`
- Types: `host-contract.d.ts`, `conformance.d.ts`, `scan.d.ts`
- Tests: host-contract, scan, conformance; lifecycle refuse-before-claim; surface subpaths
- `packages/contracts/public-surface.json` gained `sdk:subpath.*` entries
- Changelog Unreleased notes (package version left at 0.4.0 per override)

## Red then green

- Task 1: `ERR_MODULE_NOT_FOUND` for `host-contract.mjs` / `conformance/index.mjs`; then 7/7 green
- Task 2: `ERR_MODULE_NOT_FOUND` for `scan.mjs`; then scan table green; full suite 149 pass
- Task 3: whole-suite red against empty core/io stubs (`only 6 cases`); then 7/7 conformance green twice
- Task 4: surface subpath + `surface:write`; suite 157/157

## Mutations

Not separately recorded beyond red-then-green and the refuse-before-claim lifecycle case.

## Changes to drafted code / monorepo deltas

- Paths mapped to `packages/plugin-sdk` and `packages/contracts`; git at monorepo root
- Package version left at `0.4.0` (Changesets); fixtures and `baseManifest` stay on `^${SDK_VERSION}` / `^0.4.0`, not plan's `^0.2.0`
- Skipped per-package `.github/workflows/ci.yml` (root CI already matrices Node 26.13.0 and 24.15.0)
- Changelog under Unreleased instead of a fake `0.2.0` section
- `host-areas` manifests `sub-b` and `thrower`: added `audit:write` (scan sees `audit.record`)
- Hello manifest compare ignores `sdk`; asserts `sdkSatisfies` against `SDK_VERSION`
- Stripped `UNTESTED DRAFT` after green; Biome format fixes

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids / surface | pass | (suite) |
| npm test -w @stallforge/plugin-sdk | 157 pass | 157 pass |
| `scripts/ci-local.sh` | biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN | — |

## NOT RUN

- actionlint, zizmor, act
- Docker / sweep containers, volumes, networks
- Database admin URL sweep

## Owner blockers (known, not stopped)

- Name gate (product name final)
- Money spot-check
