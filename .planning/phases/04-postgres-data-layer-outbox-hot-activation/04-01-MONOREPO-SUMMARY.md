# 04-01 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `03dda87`, `1a1ce55`, `6061387`, `891c52d`, `cc3f691`. Head: `cc3f691`. Paths: `packages/contracts`, `packages/plugin-sdk`. Git at monorepo root. No npm publish. `plugins/database-postgres` unchanged (stub; next plan builds it).

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Package versions stay at 0.4.0 (Changesets) | match; no bump to 0.3.0 |
| Fixture sdk ranges stay `^0.4.0` | match; database reference asks for `^0.4.0` |
| `file:` sibling links | replaced by workspace `@stallforge/contracts` |
| Per-repo git | one monorepo root |
| Runtime seven→eight OPERATIONS assertion | left alone (deferred; plan owns it later) |
| No new runtime deps | match |
| Brand via `#contracts/brand` | match; no new brand literals |

## Built

- **adjust**: schema + reference store + `sdk.data.adjust` over loopback; batch undo with `batch_index`
- **Shared pieces**: `conformance-cases.mjs`, `physical-name.mjs`, manifest `lock_timeout_ms` / `statement_timeout_ms` + `MIGRATION_TIMEOUTS`
- **Database slot 0.3.0**: ten handlers; `slots.json` / `specs/slot-database.md` regenerated; in-memory reference plugin; `inputDefaults`; `database-driver` scan profile + `loadPlugin({ scanProfile })`
- **Numbers**: `specs/numbers.md`, reference series, capability `numbers:use`, `sdk.numbers.allocate` / `void`, fake host `numberSeries`
- Changelogs under **Unreleased** (Added / Changed / Migration); `public-surface.json` regenerated

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `03dda87` | feat(data-api): add the guarded adjust operation |
| `1a1ce55` | feat(contracts): share data conformance cases and add migration timeouts |
| `6061387` | feat(contracts): database slot shape 0.3.0 |
| `891c52d` | feat(sdk): suite input defaults and the database-driver scan profile |
| `cc3f691` | feat(contracts): number series contract and release notes |

## Red then green

Each task’s tests failed first (missing `adjust` / modules / profile / numbers), then passed after source. Surface hash refreshed after Biome format of `specs/numbers.md` and the manifest schema.

## Monorepo adaptations

- Contracts + SDK in one repo; Task 4 landed as one commit covering both packages
- Database reference fixture sdk `^0.4.0` (not `^0.3.0`); test expectations updated
- `slot-suite.mjs` / `loader.mjs` / `host-fake.mjs` patched in place (kept monorepo `defineSuite` / host APIs)
- Changelog notes under Unreleased, not a new 0.3.0 package version section
- Unrelated dirty files left unstaged: `.github/workflows/ci.yml`, `packages/contracts/test/repo-setup.test.mjs`, `scripts/ci-local.sh`

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| contracts `npm test` | 316 pass | 316 pass |
| plugin-sdk `npm test` | 198 pass | 198 pass |
| lint (both packages) | pass | pass |
| typecheck (both packages) | pass | pass |
| brand:check / plan-ids:check | pass | — |
| slot-shapes:check / surface:check / slot-suites:check | pass | — |

## NOT RUN / known fail outside this plan

- Runtime `sqlite-backend.test.mjs`: 2 fails — local conformance still asserts exactly seven `OPERATIONS` (plan: leave runtime; later plan switches to shared cases)
- `scripts/ci-local.sh` / full `act` gate (dirty local edits left alone)
- PostgreSQL 18 conformance / plugin tests (not in this plan; Docker present but unused here)
- npm publish / tag (forbidden)
- `plugins/database-postgres` implementation (next plan)

## Facts for the reader

| Item | Value |
|---|---|
| Head | `cc3f691` (pushed `active-dev`) |
| Package versions | contracts/sdk 0.4.0 (unchanged) |
| Database shape | contract_version 0.3.0, 10 handlers |
| OPERATIONS | 8, ends with `adjust` |
| Next | 04-02 |
