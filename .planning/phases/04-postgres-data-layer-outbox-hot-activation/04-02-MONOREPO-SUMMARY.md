# 04-02 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `plugins/database-postgres`, plus `scripts/stage.mjs`, `biome.json`, `docs/README.md`, root lockfile. No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Package private, not on npm | match (`private: true`, scoped `@stallforge/database-postgres`) |
| Workspace links by exact version | match (`@stallforge/contracts`/`plugin-sdk`/`cli` 0.4.0/0.4.0/0.2.0) |
| No per-repo git / workspace repos.json | match; root CI already has PG18 merge gate + nightly 16/19 |
| `test-resources` + labeled PG18 | match (`createRun`, `sft_` DBs, container cap) |
| Pooler / lock code ported, never import spike | match (handlers from reference; new pg-server/pgbouncer) |
| YOLO exact pins after `npm view` | `pg@8.23.1`, `@types/pg@8.23.1`, `rolldown@1.3.4`; install `--ignore-scripts` (no install lifecycle on those) |

## Built

- Ten handlers in one Rolldown bundle (`database-driver` scan; measured built-ins: crypto, dns, events, module, net, tls, util)
- Bundle at last build: 146024 bytes, sha256 `a3023e53b5525e5feeacd68b8c766de20a424c46c51902ec61a5b362a6d89bab`
- TLS modes, transactions, `test_connection` (incl. pooler + pooled_lock), migrate + forced RLS, eight data ops + adjust
- `test/support/pg-server.mjs` / `pgbouncer.mjs` use shared helper; PgBouncer via published ports + `host.docker.internal` (host network not reachable here; `/tmp` mounts refused)
- `test:conformance-pg` on the plugin; `scripts/stage.mjs` fixed for npm 12 colon script keys
- Notices check against the monorepo lockfile; README / CHANGELOG / docs pointer

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `6c7bedb` | feat: add the postgres database plugin with a built and scanned bundle |
| `cef25cd` | fix: detect colon-named workspace test stages |

Pushed `active-dev` to `origin` (`cc3f691..cef25cd`).

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| `npm test -w @stallforge/database-postgres` | 121 pass, 0 fail, 0 skipped | 121 pass, 0 fail, 0 skipped |
| `npm run test:conformance-pg` | 47 pass | — |
| lint / typecheck (plugin) | pass (1 biome info on notices template concat) | — |
| brand:check / plan-ids:check | pass | — |
| notices `--check` | pass | — |
| leak-check after suite | remaining 0 | remaining 0 |

## NOT RUN

- `scripts/ci-local.sh` / full `act` gate (unrelated dirty local edits on `ci.yml` / `ci-local.sh` left alone)
- PostgreSQL 16 / 19 plugin runs (nightly only per override)
- npm publish / tag (forbidden)
- Owner create of a separate `database-postgres` GitHub repo (monorepo; N/A)

## Facts for the reader

| Item | Value |
|---|---|
| Head (before this plan) | `cc3f691` |
| Plugin | `@stallforge/database-postgres` 0.1.0 private |
| Manifest sdk | `^0.4.0` |
| Next | 04-03 |
