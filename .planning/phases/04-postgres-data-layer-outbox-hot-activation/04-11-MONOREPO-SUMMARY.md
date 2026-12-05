# 04-11 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths under `packages/runtime`, root CI, `plugins/database-postgres`. No npm publish. Unrelated dirty files left alone (none at finish).

## Scaffold assumptions

| Assumption | Result |
|---|---|
| 04-01..04-10 cutover, worker helper, provider store, boot call, compose worker | match |
| Testing delta: `createRun` / sweeper / PG18 merge gate / 16+19 nightly | applied in CI jobs; local suites use existing `sft-pg18-mono` |
| `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` | match (Docker `sft-pg18-mono` on `127.0.0.1:55432`, user `stallforge`) |
| Root CI already had `conformance-pg18` / nightly 16+19 stubs | kept; added plan jobs alongside |

## Built

- `pgEnv` gate; PostgreSQL host-conformance adapter (cutover + snapshot slots); 36 cases match SQLite
- Database slot suite + store contract on both engines; broken-transaction adapter fails
- Compose profiles `postgres` / `pooler` / `worker`; digest-pinned images; `compose-secrets`; role init script
- Doctor checks: reachable, version major, roles, generation, pin (N/A on SQLite); no URL leakage
- `check-n1` lint/caps/run (monorepo git root + plugin paths); `test:readpath`; scripts wired into `check:all`
- Root CI: `postgres` (18 × Node 26.13/24.15), `scope-two-tenant`, `outbox-soak`, `crash-matrix`, `n1`
- Nightly: `postgres-19`, `postgres-matrix-long` (16/18/19), `soak-long`, `crash-long`, `n1`

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `010c93b` | test: run the host and store contracts on postgres |
| `2bf75b9` | feat: compose postgres profiles and doctor database checks |
| `f1a22ed` | feat: schema compatibility check against the previous release |
| `15d5b84` | ci: postgres matrix, nightly jobs, soak, crash and schema checks |

Head before: `d86ffdb`.

## Changes to drafted / polyrepo reference

- Monorepo paths; `#contracts/manifest` for timeout caps; N+1 git root = monorepo; plugin paths under `plugins/` and `templates/`
- Provider-contract roles use passwords (shared local PG is password-auth, not trust)
- Conformance runs group-by-group with `--test-concurrency=1` (all-groups single pass was OS-killed / OOM)
- Tracer forces `CONFORMANCE_FRESH=1` to avoid leftover slot templates
- Root workflows (no sibling checkout); keep existing `conformance-pg18` / nightly stubs

## Verification

| Check | Result |
|---|---|
| Host conformance PG vs SQLite (36 cases, 0 skipped) | pass (Node 26.13) |
| Provider slot suite + store contract + broken adapter | pass |
| `pgEnv` / tracer / negative control | pass |
| compose-files + compose-secrets + image-files | 23 static tests pass (with other suites) |
| doctor-postgres + doctor | 10 pass |
| check-n1 unit + `lint` / `lint --all` / `caps` | pass (12 files, no findings; image folder not found listed) |
| ci-workflow text tests | pass |
| lint / typecheck / brand / plan-ids / writers / routes | pass |
| actionlint | pass |
| Node 24.15 full re-run | NOT RUN (focused Node 26 only this session) |

## Image digests and versions

- PostgreSQL compose: `postgres:18@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` (server 18.7 locally)
- PgBouncer: `edoburu/pgbouncer:v1.23.1-p1@sha256:a4dd9fc8d9ccf3e78d9de9c6d4aafb543982c4bf375c1121f2fe9a64a34bad14`

## check-n1 lint --all

Pass with 12 migration files inspected; no findings.

## NOT RUN

- Compose `--profile postgres --profile pooler up --wait` live role/pooler probe and vendor-probe against compose (config renders; live up deferred — shared host already runs `sft-pg18-mono`)
- N+1 Tests 8–9 against a tagged previous release that ships `n1-prepare` (no such tag; honest `no previous tag` / predates pass)
- PostgreSQL 16 / 19 local conformance (nightly only per override)
- Full `npm run check:all` / `scripts/ci-local.sh` / `act` end-to-end
- Full suite under Node 24.15.0
- npm publish / tag (forbidden)
- Second managed vendor probe (owner checkpoint from 04-09 — still open)

## Facts for plan 04-12

| Item | Value |
|---|---|
| Scripts | `test:pg`, `test:conformance:pg`, `test:conformance-pg`, `test:readpath`, `check:n1`, `compose:secrets` |
| CI jobs (merge) | `postgres`, `scope-two-tenant`, `outbox-soak`, `crash-matrix`, `n1` (+ existing `conformance-pg18`) |
| Nightly jobs | `postgres-19`, `postgres-matrix-long`, `soak-long`, `crash-long`, `n1` |
| Head before | `d86ffdb` |
| Last SHA | `15d5b84` |
| Next | 04-12 |
| Owner checkpoint | open — second vendor probe NOT RUN (carried from 04-09) |
