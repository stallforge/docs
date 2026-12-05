# Plan 03-07 Summary

**Completed:** 2026-12-02
**Status:** done (committed locally on active-dev; not pushed per plan)

## Built

Shape-driven slot suites in `plugin-sdk`: `defineSuite` / `runHostCases` / `runPluginCases` / `runSlotSuite` read each slot shape from contracts; nineteen in-memory reference plugins under `fixtures/slots/`; `tools/gen-slot-suites.mjs` with `fileProblems` / `suiteProblems` and `slot-suites:check`; types, surface signature, changelog and CI step.

## Red then green

- Task 1: `shape-suites.test.mjs` failed on missing `runSlotSuite` / cache reference; green after suite edits + cache plugin; deleted the obsolete “shape pending → not_run” test.
- Task 2 / 3: `PENDING` shrink failed until each batch of reference plugins existed; green with `PENDING=[]`.
- Task 4: `gen-slot-suites.test.mjs` failed on missing `fileProblems` / `suiteProblems` exports; green after generator replace.

## Mutations

| Mutation | Result |
|---|---|
| Corrupt any handler output in a reference plugin | suite fails (payment keeps unchecked handlers named by the test) |
| Wrong output / no load / wrong error / missing rejection | negative controls fail as named |
| Suite with no plugin cases / no shape | check fails / reports `not_run` |
| Missing or extra suite file; no shape, cases, reference, or bad claim | `suiteProblems` / `fileProblems` name the line |

## Changes to drafted code

- None beyond Biome format of new files. No contracts shape-rule change was required; every reference plugin passed its shape cases as drafted.
- Generator write mode rewrote 20 suite files with identical content (no git diff).

## Workspace guards (also inside `npm test` / cross-repo CI)

- `npm run slot-suites:check` in `plugin-sdk`
- `npm run slot-shapes:check` in `contracts`

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids / surface / slot-suites:check | pass | (covered by full test) |
| `npm test` | 164 pass | 164 pass |

## NOT RUN

- Nothing for this plan’s automated gates. Publish and push deferred (plan: never push / never publish).

## Open questions

- None blocking the next plan.

## Commits (local)

- plugin-sdk: `14562a2`, `89b6b91`, `f5c1250`, `7e9b83e`, `c6e1d56` (ahead of origin; not pushed)
- contracts: `b26961a` surface signature (ahead of origin; not pushed)
