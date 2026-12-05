# 03-07 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `33e8cae` (shape-driven suites + cache), `5a25536` (batch A refs), `fe9f73d` (batch B refs), `52e15f7` (regression guard). Head after plan: `52e15f7`.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| ES module + `#contracts/*` → `@stallforge/contracts/*` | match |
| slot shapes and handlers already present for all 20 slots | match (precheck with `--root packages/contracts`) |
| scripts: test/lint/typecheck/brand/surface/slot-suites | match; test now ends with `slot-suites:check` |
| Paths | `packages/plugin-sdk`; git at monorepo root |
| Package version | left at 0.4.0 (Changesets) |

## Built

- `packages/plugin-sdk/src/slot-suite.mjs`: shape-driven `defineSuite`, `runPluginCases` (fresh load per case, `$step`, schema + error-by-code), `runSlotSuite`
- `packages/plugin-sdk/tools/lib/reference.mjs`, `tools/gen-slot-suites.mjs` (`fileProblems`, `suiteProblems`, `--check`)
- `fixtures/slots/<slot>/{plugin.json,index.mjs}` for 19 slots; payment stays `fixtures/fake-payment`
- Tests: `test/shape-suites.test.mjs`, `test/gen-slot-suites.test.mjs`; obsolete pending-shape test removed from `slot-suites.test.mjs`
- Types `types/slot-suites.d.ts`, typed `./slot-suites` export, surface signature includes `runSlotSuite`
- Changelog Unreleased; root CI unit job runs `slot-suites:check`; `ci-workflow` test asserts it
- Per-package `ci.yml` skipped (none under plugin-sdk); root CI wired instead

## Red then green

- Task 1: `ERR_MODULE_NOT_FOUND` (reference.mjs); obsolete pending-shape test failed `0 !== 19` then removed; green for cache + payment
- Task 2: missing batch A folders (ENOENT on database/queue); green including file-storage negative controls
- Task 3: missing fulfillment; green with `PENDING = []` (20/20)
- Task 4: missing `fileProblems` export; green after generator replace

## Mutations

| Mutation | Named test | Result |
|---|---|---|
| Corrupt every exercised handler output | shape-suites mutation | fail noticed for all; payment authorize/completeAction/capture/refund exempt |
| Wrong cache `found` type / broken plugin.json | negative control | fail / loads fail |
| Wrong file-storage error code / missing `..` reject | negative control | fail with expected messages |
| Empty cases / null shape | negative control | has-plugin-cases fail / shape not_run |
| Generator missing/extra/no-shape/no-cases/no-ref/wrong claim | gen-slot-suites negatives | each line found |

## Changes to drafted code / monorepo deltas

- Paths → `packages/plugin-sdk`; git at monorepo root; changelog under Unreleased (not 0.2.0)
- Reference plugin manifests use `sdk: "^0.4.0"` (host is 0.4.0; draft had `^0.2.0`)
- Root CI step instead of per-package workflow; `ci-workflow` test asserts `slot-suites:check`
- Commit subjects lowercase for commitlint; biome reflow on drafted files
- Draft markers stripped; no contracts shape data changes needed
- `npm test` chains `gen-slot-suites.mjs --check` after the test files

## Final exports (vs Interfaces)

Match: `defineSuite`, `runHostCases`, `runPluginCases` (with `afterLoad`), `runSlotSuite`, `referenceDir`, `fileProblems`, `suiteProblems`. Typed subpath `./slot-suites`. No barrel file.

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | pass (brand/plan-ids/surface/slot-suites) |
| surface:check / slot-suites:check | pass | pass |
| npm test -w @stallforge/plugin-sdk | 166 pass | 166 pass |
| `scripts/ci-local.sh` | biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN | — |

Workspace guards noted for later: `npm run slot-suites:check` (plugin-sdk) and `npm run slot-shapes:check` / `node packages/contracts/tools/slot-shapes-sync.mjs --root packages/contracts --check` (contracts); both covered inside package tests / CI where wired.

## NOT RUN

- actionlint, zizmor, act (not installed)
- Docker / sweep:preflight containers

## Owner blockers (known, not stopped)

- Name gate (product name final)
- Money spot-check
