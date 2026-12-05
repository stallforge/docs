# 04-08 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (cutover, gated store, services, assembly). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| 04-03..04-07 interfaces (provider store, gate, active backend, outbox, idempotency, numbers, public limit) | match |
| `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` for PostgreSQL 18 | match (Docker `sft-pg18-mono` on `127.0.0.1:55432`) |
| Unscoped `lock_leases` from 0080 (no polyrepo `0110` scope migration yet) | match — helpers/crash-child/gated-store tests adapted |
| Host already exposes `setScope` / `setOutbox` | match |

## Built

- Migration `0100_cutover` (`cutover_ledger`, `system_generation`, `boot_connection`, `boot_recovery`)
- Cutover engine: copy, digest verify, CAS boot flip, dry run, rollback before flip
- Boot connection seal/open; retired SQLite statement guard; gated store for cutover hold
- Boot recovery + nine-point crash matrix; `check:writers`
- Kernel `createServices` / `createBackground`; assemble wires anchor, gated store, backend, layer options, cutover activate to commerce
- Docs: `docs/cutover.md`

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `cb0dd4d` | feat(cutover): copy, verify and flip the system store to postgresql |
| `ed90a2f` | feat(cutover): refuse writes during the hold, dry run and rollback |
| `13e548c` | test(cutover): write the crash outcomes before the matrix |
| `54ac083` | feat(cutover): recover an interrupted switch at every kill point |
| `29774fa` | feat(kernel): wire data layer, outbox, idempotency and cutover |

Head before: `22e8586`. Pushed `active-dev` through `29774fa`.

## Changes to drafted / polyrepo reference

- Kept unscoped `lock_leases` (mono 0080); adapted seed/crash/gated-store SQL
- `WorkerRefusal` inlined in `background.mjs` (no worker package yet)
- Assemble wiring for this plan only (no degraded boot, database routes, or worker consumers from later plans)
- Store-level refusal covers cutover hold only; swap/maintenance stay route-level
- Host events stay sync on SQLite until commerce arms outbox via `setOutbox`
- Removed unused `fs` import from `check-writers.mjs` for Biome

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Focused cutover / gate / kernel suites (with PG 18) | pass | 25 pass, 0 fail |
| Crash matrix (`test:crash`) | 37 pass (incl. suite) | — |
| Full `npm run check:all` with PG 18 | 710 pass, 0 fail, 1 skipped | — |
| lint / typecheck / brand / plan-ids / deps / routes / boundaries / scope / writers / sqlite-api | pass | — |

## NOT RUN

- `CUTOVER_LONG=1` / 1,000,000-row crash and lag variants
- `PG_TEST_POOLED_URL` / PgBouncer cases
- Full `npm test` / `check:all` under Node 24.15 (affected suites only)
- `scripts/ci-local.sh` / full `act` gate
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Boot recovery on every postgres restart, setup page, worker (later plans)

## Facts for the reader

| Item | Value |
|---|---|
| Head before | `22e8586` |
| Last SHA | `29774fa` |
| Next | 04-09 |
| Lag p99 (normal dry run) | within 250 ms budget (lag test passed) |
| Crash matrix | 37/37 pass |
