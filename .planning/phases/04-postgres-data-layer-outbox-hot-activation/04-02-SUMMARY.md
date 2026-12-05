---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 02
subsystem: database-postgres-plugin
tags: [postgres, database-slot, tls, rls, adjust, bundle, tier-0]
requires: [04-01]
provides:
  - database-postgres 0.1.0 (ten-handler PostgreSQL provider, single-file bundle, driver scan profile)
  - workspace manifest entry for database-postgres (group plugins)
  - plugin-sdk slot suite option scanProfile
affects: [04-03, 04-04, 04-05, image allow-list, runtime provider seam]
status: complete
completed: 2026-12-03
---

# Phase 4 Plan 02: database-postgres plugin Summary

The PostgreSQL provider for the `database` slot is built, tested against real servers and pushed.
It is a single reproducible Rolldown bundle (142960 bytes, sha256
`fb2d624b74525352a9c24ccc7426eb76681d6ee0e3866ae7f2aa97645949faba`, printed by `node tools/print-hash.mjs`;
the hash changes with every source change, so it is only the value at this plan's last commit).

## Repositories and commits (all on `active-dev`, signed, DCO sign-off)

| Repo | SHA | Message |
| --- | --- | --- |
| database-postgres | 7d77602 | build: set up shared rules, tooling and pinned dependencies |
| database-postgres | 1270209 | feat: add the postgres database plugin with a built and scanned bundle |
| database-postgres | de59779 | feat: add transactions, tls modes and error mapping |
| database-postgres | ad6e383 | feat: add test_connection, scoped migrations and data operations |
| database-postgres | f6e0ffb | ci: add the postgres matrix and nightly workflows |
| database-postgres | 437b57a | docs: add readme, changelog and third-party notices |
| workspace | 5888e47 | feat: list the database-postgres repository |
| plugin-sdk | 71d2631 | feat(sdk): pass a scan profile to the slot suite loads |

Pushed under the owner's blanket approval: GitHub repository `stallforge/database-postgres` was created
(**private**, no template files) and `active-dev` pushed; the workspace commit and the plugin-sdk commit
were pushed. Before the push: `git ls-files` checked, `gitleaks detect` scanned 6 commits, no leaks.
The plan's "STOP for the owner" checkpoint was overridden by that approval; the owner's confirmation text
is the YOLO message of this session. `main` was not created or pushed.

## What was built

- Ten handlers: `ping`, `test_connection`, `query`, `begin`, `tx_query`, `commit`, `rollback`,
  `execute`, `migrate`, `close`.
- Connection descriptor on every call, four TLS modes (verify-full, verify-ca-pinned,
  encrypted-unverified with acknowledgement, plain-local for loopback or `local: true`), no fallback, URL TLS
  parameters refused, certificate errors mapped to `unavailable` with the choices.
- Transaction handles (`tx_<uuid>`), max 20 open, idle rollback after 30 s; `?` to `$n` translation.
- Value mapping (bigint/numeric as text, UTC ISO timestamps, bytea as base64, JSON parsed).
- Data API: eight operations with a hand-written schema interpreter (Ajv uses `new Function`, which the
  driver scan refuses), forced row-level security with policy `scope_isolation`, scope set inside the
  `begin` round trip, guarded atomic `adjust` with a probe for the miss reason, sorted row locks in batch.
- `migrate`: additive only, global advisory lock, ledger table `database_postgres_tables`
  (`DEFAULT uuidv7()` on 18+), problem list for unsafe changes.
- `test_connection`: reachable, version, tls, runtime_role, owner_role, pooler, pooled_lock, extensions,
  target_empty plus facts; never echoes a URL or password.
- CI (PostgreSQL 16 and 18 on Node 26.13.0 and 24.15.0, service container, sibling checkouts incl. cli),
  nightly (PostgreSQL 19 full suite, conformance/adjust/scope/migrate on 16, 18, 19), both with the action
  SHAs copied from the sibling workflows and read-only permissions.
- `tools/notices.mjs` (+ test) keeps `THIRD_PARTY_NOTICES.md` in step with the lock closure of `pg`.
- README (tier 0, hash, TLS modes, tests, license, DCO, About the name) and CHANGELOG.
- Workspace: `database-postgres` entry after `runtime`, group `plugins`, package `database-postgres`;
  `repos.test.mjs` updated for the new order, package set and group.

## Verification

| Check | Result |
| --- | --- |
| `npm test` in database-postgres (PG 18 container) | 104 pass, 0 fail, 0 skipped (before the notices test); notices test 3 pass |
| Conformance on PostgreSQL 16 and 18 | 29/29 each (run during Task 3) |
| `npm run typecheck`, `brand:check`, `plan-ids:check` | pass |
| `npm run lint` | no errors; 11 warnings (`noNonNullAssertion`) and 2 infos, left as is |
| workspace `npm test` | 76 pass, 0 fail |
| plugin-sdk `npm test` | 197 pass, 0 fail (new case for `scanProfile`) |
| PgBouncer test (`edoburu/pgbouncer:v1.23.1-p1`, transaction mode) | pass: pooled detected, lock holds, wrong `pooled` claim reported |
| Driver scan | bundle passes `database-driver`; measured built-ins: crypto, dns, events, module, net, tls, util |

### NOT RUN

- **PostgreSQL 19** (no local image; the nightly workflow runs it; `postgres:19` manifest exists on the registry).
- **Node 24.15.0** (local runtime is the newer one only).
- **GitHub Actions**: not observed. The first CI run may fail on install because `plugin-sdk` links `file:../contracts` and the sibling checkouts use `active-dev` heads; I did not check the run.
- **TLS tests** need Docker and openssl; they were run locally with Docker and are skipped (reported, not failed) against a shared `PG_TEST_ADMIN_URL`.
- No separate red-test run was recorded for every file of Tasks 3 and 4; tests and sources were written together and fixed until green.

## Changes to drafted code and deviations

- Timeouts: `statement_timeout` as a startup parameter is refused by PgBouncer (and managed poolers). A pooled
  descriptor now uses the client-side `query_timeout`; `test_connection` never sends the startup timeout so a wrong
  `pooled` claim reads as `pooler_mismatch`, not "unreachable".
- Pool: added an `opening` counter so the 20-handle limit holds under simultaneous `begin`; the connect-timeout message is mapped to
  `unavailable`/`connection`.
- `row_level_security: false` creates no policy and does not enable RLS (the draft denied every row).
- Validation: a non-object `input.input` is reported as `bad_input` with reason `schema`, matching the reference store (validation-parity test, 83 cases).
- Slot suite: the shared `test-connection-passes-for-a-working-database` case names its own placeholder URL, and a key a case sets is never replaced by `inputDefaults`. The test harness therefore points that single handler call at the real server
  through a handler wrapper installed by `afterLoad`. The suite also needed the driver scan profile: I added a `scanProfile` option to
  `runPluginCases` and `runSlotSuite` in plugin-sdk (types, changelog, test) because the suite loaded every plugin with the default scan.
  `afterLoad` does not reset tables, since each test uses a fresh database.
- Biome: added `!dist` and `!.cursor` to its ignore list; the repository remote is `stallforge/database-postgres` as the manifest says.
- `workspace/repos.json` carries `package: "database-postgres"` as planned; the package is `private: true` and was not published.

## Findings to carry forward

- The profile's `module` built-in lets the bundle `createRequire` anything, so the scan is a guardrail, not a sandbox, for this bundle.
- The `fs`, `util/types` and pgpass pieces of `pg` are stubbed in the build.
- Trust tier 0 stays **Partial** (no signatures yet).
- `contracts` 0.3.0 and `plugin-sdk` 0.3.0 are linked by `file:` in this repo; publishing and pinning follow the package plan.

## Self-check

- No `UNTESTED DRAFT` marker remains in the repository.
- No plan, phase, task or requirement number in code or git text (`plan-ids:check` passes).
- Nothing was published and no tag was created. The planning repository was not committed to.
