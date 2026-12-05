# Plan 03-02 Summary

**Completed:** 2026-12-02
**Status:** done

## Built

SQLite system store (`openSystemStore` / `prepareSystemStore`), forward-only migration runner with lock and checksums, portable SQL checker, boot record compare-and-set, core migration `0001_boot_record`, and `SQLITE_API_USED` for the surface guard.

## Red then green

- Tracer `fresh data directory` failed with `ERR_MODULE_NOT_FOUND` for `src/store/errors.mjs` before modules existed; then 15/15 store tests green.
- Migrate + portable: 30/30 green including two-process race (40 steps once).
- Boot record: 8/8 green.
- Full suite: 85/85 on Node 26.13.0 and 24.15.0.

## Mutations

| ID | Change | Named test |
|---|---|---|
| runner a | removed applied checksum comparison | `changed file` went red |
| runner c | removed `findDialectProblems` in validateSource | `not portable` went red |
| runner d | recorded ledger row even when step SQL threw | `failing step` went red |
| runner b | ledger-before-transaction race | NOT mutated live; kept structural design (ledger read inside `BEGIN IMMEDIATE`); two-process test still green |
| boot a | removed generation compare-and-set | `stale generation` went red |
| boot b | UPDATE via store instead of handle | NOT RUN as a live edit; same-transaction test already proves flip uses the tx handle |

## Changes to drafted code

- JSDoc on store/migrate/open options, StoreError options, lane generic, RegExp RULES for TypeScript 7.
- Migration failure message uses `Error`/`String` instead of bare `.message`.
- Boot-record generation check loop rewritten without `forEach` return (Biome).
- Import organize on store-boundary test.

## Portable SQL rules enforced

Refuse: AUTOINCREMENT, INSERT OR, REPLACE INTO, ON CONFLICT, WITHOUT ROWID, PRAGMA, ATTACH/DETACH/VACUUM, transaction control, GLOB/ROWID, SQLite date functions, JSON operators, CURRENT_TIMESTAMP/DATE/TIME, BLOB/REAL/FLOAT/DOUBLE/BOOLEAN/NUMERIC/DECIMAL, TEMP/TEMPORARY/VIRTUAL, STRICT. Require TEXT/INTEGER/BIGINT only; one column or constraint per line.

## node:sqlite

| Major | Version | Result |
|---|---|---|
| 26 | 26.13.0 | check:sqlite-api pass (used list checked) |
| 24 | 24.15.0 | check:sqlite-api pass; full suite 85 pass |

## NOT RUN

- `check:routes` registry enforcement (no registry yet).
- Live boot-record mutation b (see above).
- Live runner mutation b (structural; race test still green).
