# 04-09 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (setup UI, TLS policy, boot, degraded mode, vendor probe). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| 04-02..04-08 interfaces (plugin bundle, cutover engine, gated store, assemble wiring) | match |
| `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` for PostgreSQL 18 | match (Docker `sft-pg18-mono` on `127.0.0.1:55432`) |
| Guard already had `exempt` / `DATABASE_CALL_DEFAULT_MS` from earlier mono work | match |
| Extension already exempts database-slot plugins | match |

## Built

- TLS policy (`validateConnectionInput`, `tlsFindings`, `ACK_TEXT`) and redact keys for connection fields
- Routes: `POST /api/setup/database/test|migrate`, `GET .../status` with `system:migrate` / `system:read`
- Setup HTML page + `/admin/setup` Accept negotiation; structure and page-flow tests (no browser)
- Config keys: `databaseConnectionPath`, `jobs`, `workerHealthPort`, `cachePollMs`
- Postgres boot path, wiped-volume refusal, degraded kernel + serve recovery loop
- Loader per-call timeouts for exempt plugins; layer `x-instance-warnings`; doctor `database-tls`
- `tools/vendor-probe.mjs` with suite + dry-run cutover; docs for setup and probe

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `ebc2b23` | feat(setup): add test-connection dry-run and migrate routes |
| `e925d2c` | feat(setup): add the database setup page |
| `c5bed75` | feat(kernel): boot on postgres with degraded recovery |
| `df1bc96` | feat(tools): add the vendor probe |

Head before: `29774fa`. Pushed `active-dev` through `df1bc96`.

## Changes to drafted / polyrepo reference

- Assemble adapted from polyrepo without worker `createConsumers` (worker plan later)
- Kept monorepo `check:all` script shape; no polyrepo `check:n1` / husky / sibling tools
- Lint: unused `ctx` on status handler; unused `envName` in doctor-tls test
- Boot-record unit/assemble tests updated for postgres + migrating + `boot_refused`
- Commit subjects shortened for commitlint (72-char, lowercase)

## Owner action required

The vendor probe is ready. Please run it against a second managed PostgreSQL vendor (not the one already tested). Put the vendor settings in a file outside every repository (variable names are in `packages/runtime/docs/vendor-probe.md`), run `node tools/vendor-probe.mjs --env-file <path>` in the runtime folder, and paste the report here, or tell me you waive the second vendor.

**Checkpoint status: NOT RUN / waiting owner** — local scratch probe PASS via `test/tools/vendor-probe.test.mjs`; second managed vendor was not exercised and is not claimed waived.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Focused 04-09 suites (with PG 18) | 33 pass (22 unit + 11 PG) | 39 pass, 0 fail |
| Full `npm run check:all` with PG 18 | 736 pass, 0 fail, 1 skipped | — |
| lint / typecheck / brand / plan-ids / deps / routes / boundaries / scope / writers / sqlite-api | pass | — |

## NOT RUN

- Second managed vendor probe (owner checkpoint — waiting)
- `PG_TEST_TLS_URL` / `PG_TEST_TLS_CA_FILE` self-signed TLS server cases
- Browser walk of `/setup` and `/admin/setup` (structure + syntax tests only; owner should walk at the gate)
- Full `npm test` / `check:all` under Node 24.15 (affected suites only)
- `scripts/ci-local.sh` / full `act` gate
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Worker process / consumers (next plan)

## Facts for the reader

| Item | Value |
|---|---|
| Head before | `29774fa` |
| Last SHA | `df1bc96` |
| Next | 04-10 |
| Owner checkpoint | open — second vendor probe NOT RUN |
