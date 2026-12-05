# 04-03 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (provider seam, active store, lock strategies, image pins). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Provider over database slot; active proxy by generation | match (`createProviderStore`, `createActiveStore`) |
| Connection / role / `{ rows, row_count }` from 04-01 | match (decode + bound connection on query/begin) |
| Lock strategies `sqlite-row` / `pg-xact`; `postgres` namespace | match; empty `migrations/postgres/` (later plans add files) |
| Image pin check for image official database plugins | match (`image-pins.mjs`, pin tool, boot qualify) |
| Workspace paths; no per-repo git | match |

## Built

- Provider store maps slot handlers to the SQLite store interface; active store retargets only with a newer generation
- Shared nine-case contract suite on SQLite and real PostgreSQL 18
- Migration runner uses strategy seam; SQLite skips `postgres` sources; PG race / timeout / checksum / order cases green
- Image pin reader/check, pin tool, loader `database-driver` scan profile for image database plugins, docs and changelog
- SQLite store: finite-number params; misuse inside a transaction rejects as a promise

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `b792fe3` | feat(database): add a provider store and a retargetable active store |
| `aee5ebc` | test(database): add store contract suite for both engines |
| `911ca0e` | feat(store): add lock strategies and a postgres migration runner |
| `7cebe17` | feat(kernel): refuse an image database plugin with a wrong pin |

Head before this plan work on the branch tip was `c61a730` (CI prep landed after `cef25cd`). Pushed `active-dev` through `7cebe17`.

## Assumption mismatches (A1–A6)

- **A1 replaced by 04-01 shapes:** answers are `{ rows, row_count }`; connection and role ride on `query` / `begin`
- **A5:** bundle exports `handlers`; tests call them via `pg-slot.mjs` with scratch databases
- **A6:** `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` set for this run (PostgreSQL 18 Docker on `127.0.0.1:55432`). `PG_TEST_POOLED_URL` not set

## Changes to drafted code

- Provider: connection/role binding; decode uses `rows`/`row_count`; `mapSlotError` also reads `details.reason`
- `prepareProviderStore` requires `connection` and uses `role: 'owner'`
- Premature reference `migrations/postgres/*.sql` (scope / number tables) omitted until those core migrations exist

## Mutation proofs (not committed)

1. Equal generation accepted → stale-generation test failed; restored green

(Additional polyrepo proofs for call-start routing, rollback, advisory-lock-before-ledger, and statement timeouts remain valid on the adapted code.)

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Affected 04-03 suites (database + migrate + pins + assemble) | pass | 75 pass, 1 skipped |
| Full runtime tests (`--test-concurrency=1`) | 480 pass, 0 fail, 1 skipped | — |
| lint / typecheck / brand / plan-ids / deps / routes / boundaries / sqlite-api | pass | — |

Default parallel `npm test` can flake `test/guard/guard-kernel.test.mjs` readiness under PG load; serial run is green. Isolated guard suite: 7/7.

## NOT RUN

- `PG_TEST_POOLED_URL` / PgBouncer concurrent migration case (variable unset)
- `scripts/ci-local.sh` / full `act` gate (left alone; may still show unrelated local edits)
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Image build pin-tool wiring (later container plan)

## Facts for the reader

| Item | Value |
|---|---|
| Head (plan start note) | `cef25cd` (04-02); branch tip before commits `c61a730` |
| Last SHA | `7cebe17` |
| Next | 04-04 |
