# 03-02 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `c005e3b` (store), `2901173` (migrate/portable tests), `0a3233a` (boot tests), `d12c274` (boundary/changelog). Head after plan: `d12c274`.

## Built

- `packages/runtime/src/store/*`: promise-based SQLite system store, portable SQL checker, forward-only migration runner, boot record compare-and-set, normalize helpers, error mapping
- `packages/runtime/migrations/core/0001_boot_record.sql`
- Tests: store, migrate, portable, boot-record, store-boundary; helpers crash-writer and migrate-worker
- Changelog Unreleased line for the system store

## Red then green

- Tracer `fresh data directory` failed with `ERR_MODULE_NOT_FOUND` for `src/store/errors.mjs` before modules existed; then 15/15 store tests green
- Migrate + portable: 30/30 green including two-process race (40 steps)
- Boot record: 8/8 green
- Boundary: 2/2 green
- Full runtime suite: 82/82 on Node 26.13.0 and Node 24.15.0

## Mutations

| ID | Change | Named test |
|---|---|---|
| runner a | removed applied checksum comparison | `changed file` went red |
| runner c | removed `findDialectProblems` in validateSource | `not portable` went red |
| runner d | recorded ledger row even when step SQL threw | `failing step` went red |
| runner b | ledger read before step transaction | two-process stayed green (race not reproduced); kept structural design (ledger read inside `BEGIN IMMEDIATE`) |
| boot a | removed generation compare-and-set and `AND generation = ?` | `stale generation` went red |
| boot b | UPDATE via `tx.store.run` instead of `tx.run` | same-transaction test went red with store misuse |

## Changes to drafted code

- Unused imports removed from `index.mjs` (Biome)
- Boot-record generation loop rewritten without `forEach` return (Biome)
- Import organize on store-boundary test; stripped `UNTESTED DRAFT` markers after green
- Paths mapped to `packages/runtime` (monorepo override); git at monorepo root

## Portable SQL rules enforced

Refuse: AUTOINCREMENT, INSERT OR, REPLACE INTO, ON CONFLICT, WITHOUT ROWID, PRAGMA, ATTACH/DETACH/VACUUM, transaction control, GLOB/ROWID, SQLite date functions, JSON operators, CURRENT_TIMESTAMP/DATE/TIME, BLOB/REAL/FLOAT/DOUBLE/BOOLEAN/NUMERIC/DECIMAL, TEMP/TEMPORARY/VIRTUAL, STRICT. Require TEXT/INTEGER/BIGINT only; one column or constraint per line.

## node:sqlite

| Major | Version | Result |
|---|---|---|
| 26 | 26.13.0 | check:sqlite-api pass; suite 82 pass |
| 24 | 24.15.0 | check:sqlite-api pass; suite 82 pass |

## Checks

- lint / typecheck / brand / plan-ids pass
- check:deps pass; check:sqlite-api pass; check:routes NOT RUN (no registry)
- `scripts/ci-local.sh`: biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN

## NOT RUN

- actionlint, zizmor, act, Docker/sweep preflight
- route registry check (stub until HTTP layer)
- Live reproduction of runner mutation b race (structural; two-process test still green)

## Owner blockers (known, not stopped)

- Name gate (product name final)
- Money spot-check
