# 04-10 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (worker process, consumers, compose profile, health check). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| 04-06..04-09 interfaces (outbox, jobs, cache poll, cutover, config keys, degraded kernel) | match |
| `background` already had `WorkerRefusal` stub, `status()`, consumers hooks, `allowRun` / jobs mode | match — moved `WorkerRefusal` to `preconditions.mjs` |
| `services.hostOptions.allowRun` / `tickLock` already wired for once-per-tick | match |
| `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` for PostgreSQL 18 | match (Docker `sft-pg18-mono` on `127.0.0.1:55432`) |
| Compose postgres/pooler profiles belong to later plan | match — added **only** the `worker` service |

## Built

- Worker command: refuses SQLite / missing system store / cache poll off (exit 2); unreachable DB exit 1; no recovery token
- Worker instance: kernel without public listener, health port only (`/health/live`, `/health/ready`), derived plugin epoch reload (cap 10 then `{ restart: true }`)
- Background: forced start runs relay, cache poller, consumers, housekeeping; `jobs=worker` keeps API idle until `force: true`
- Queue consumers registry/loop (exactly-once success, lease redelivery, maxAttempts, stop waits)
- Compose `worker` profile (no published ports, healthcheck via `healthcheck.mjs worker`)
- Docs: `docs/worker.md`; `docs/container.md` no longer calls the role reserved

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `27e2143` | feat(worker): add the worker command with health port and refusals |
| `9b510bb` | feat(worker): consumers, reload on plugin changes and graceful shutdown |
| `d86ffdb` | feat(worker): add the compose service and health check |

Head before: `df1bc96`. Pushed `active-dev` through `d86ffdb`.

## Changes to drafted / polyrepo reference

- Monorepo paths under `packages/runtime`; workspace links (no sibling `$REPOS`)
- Compose: worker service only (no postgres/pooler from polyrepo compose)
- Copied `test/support/conformance-timing.mjs` (needed by worker helpers; was missing in mono)
- `image-files.test.mjs` allows the optional `worker` service beside `app`
- `check-routes` exempts `src/worker/health.mjs` (writers already allow-listed `commands/worker.mjs`)
- Measured: quiet reloads 0; largest job gap after stop ~1028–1041 ms; shutdown ~1.5–3.2 s

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Worker + ops focused (`test/worker/*.test.mjs` + compose/healthcheck-worker) | 14 pass, 0 fail | 14 pass, 0 fail |
| Full `npm run check:all` with PG 18 | 750 pass, 0 fail, 1 skipped | — |
| lint / typecheck / brand / plan-ids / deps / routes / boundaries / scope / writers / sqlite-api | pass | — |
| `docker compose --profile worker config` | OK | — |

## NOT RUN

- Second managed vendor probe (owner checkpoint from 04-09 — still waiting)
- `PG_TEST_TLS_URL` / pooled URL cases
- Full `npm test` / `check:all` under Node 24.15 (focused worker+ops only)
- `scripts/ci-local.sh` / full `act` gate
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Compose postgres/pooler profiles (next plans)

## Facts for the reader

| Item | Value |
|---|---|
| Head before | `df1bc96` |
| Last SHA | `d86ffdb` |
| Next | 04-11 |
| Owner checkpoint | open — second vendor probe NOT RUN (carried from 04-09) |
