# 04-04 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (write gate, swap, hot activation, maintenance). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| A1: 04-03 active store / `kernel.sqliteStore` present | match |
| A2: drain via `gateDrainMs` env (gate before store) | match |
| A3: `gateExempt` only for maintenance; swap/cutover refuse all writes | match |
| A4: plugin routes excluded by `/plugins/<name>/` prefix | match |
| Workspace paths; no per-repo git | match |

## Built

- `createWriteGate` with hold/admit/drain/assertWritable; layer admits after stage check before body read
- `createAppSwap` stable fetch handler: hold → drain → prepare → build → warm → swap → afterSwap → release
- Hot activation routes (`activate` / `deactivate`) and restart fallback mode
- Maintenance mode persisted as `core` / `maintenance.enabled` with `system:maintenance`; sign-in stay gate-exempt
- Job gating via `allowRun`; write-gate readiness details; Ajv compile cache across layers
- Bundle hash / load-key audit; builder boundary rule already present; `docs/hot-activation.md`

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `7c577d2` | feat(http): add write gate, stable handler and hot plugin activation |
| `45b393a` | feat(gate): add maintenance mode, job gating and write gate details |
| `6f0796e` | feat(http): harden swap, add compile cache and restart mode |
| `2897908` | test(loader): audit bundle hash and load key rules |

Head before: `7cebe17`. Pushed `active-dev` through `2897908`.

## Load run counts

```json
{"failedReads":0,"missing":0,"refused":0,"longestDrain":2076,"acknowledged":24,"liveHandles":0}
```

(Node 24.15 longestDrain 2117; same zeros.)

## G6 DIFFERENCE

Bundles are written by the operator/build tool before the loader sees them; the loader verifies the hash before import and never runs a package manager (recorded in `bundle-audit.test.mjs`).

## Changes to drafted code

- Reuse HTTP metric hooks on the shared metrics object so layer rebuilds do not redefine counters
- Settings created in assemble for maintenance (not only on the loader)
- Export `routes` from activation and maintenance route modules for `check:routes`
- Housekeeping timer renamed so it does not collide with the maintenance service
- Monorepo assemble kept 04-03 active-store / image-pins wiring; did not pull later cutover/boot paths from the polyrepo reference

## Mutation proofs (not committed)

Polyrepo proofs remain valid on the adapted code (admit-counts-exempt, admit-after-body, skip-maintenance-load, skip-warm, skip-compensate). Not re-run as committed mutations in this monorepo pass.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Task verify suites (gate/swap/hot-activation/load/cache/audit) | pass | 44 pass |
| Full `npm test` with PG 18 | 500 pass, 0 fail, 1 skipped | — |
| `npm run check:all` (lint/typecheck/brand/plan-ids/deps/routes/boundaries/sqlite-api + tests) | pass (479 pass / 22 skipped without PG env at that moment; re-checked with PG via `npm test`) | — |

## NOT RUN

- `PG_TEST_POOLED_URL` / PgBouncer concurrent migration case (variable unset) — 1 skipped
- `scripts/ci-local.sh` / full `act` gate
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Re-committed mutation proofs (behavior covered by green suites)

## Facts for the reader

| Item | Value |
|---|---|
| Head before | `7cebe17` |
| Last SHA | `2897908` |
| Next | 04-05 |
