# 04-05 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (postgres data backend, tenancy, RLS). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Workspace contracts/plugin-sdk already linked (no `file:` relink) | match (0.4.0 workspace) |
| Provider `transaction(fn, { scope })` already forwards begin scope | match (from earlier plans) |
| `applyTables` skips SQLite DDL when `store.kind === 'postgres'` | match |
| `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` for PostgreSQL 18 | match (Docker `sft-pg18-mono` on `127.0.0.1:55432`) |
| Cutover wiring (`host/index`, assemble, loader-adapter) left for later | match — untouched |

## Built

- `createPostgresDataBackend` with `toSlotScope` mapping; pg harness + process template role helper
- Shared contracts `dataBackendCases` (incl. adjust) on SQLite and PostgreSQL; local conformance file removed
- SQLite `adjust` (atomic guarded UPDATE); retargetable `createActiveBackend`
- Core `0070_tenancy` (tenants/stores); default scope, mode, metadata rule; audit area optional scope
- Postgres `0070_scope_policies` (`apply_scope_policies`, `grant_runtime_role`); `check:scope`; attack (29) and two-tenant isolation; `docs/tenancy.md`

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `4fa29a1` | feat(data): add the postgres data backend with scope mapping |
| `ca99aa4` | feat(data): share data cases on both engines and add sqlite adjust |
| `6a1666c` | feat(tenancy): add default scope, mode setting and audit scope |
| `deb271a` | feat(tenancy): add rls backup, scope check and isolation tests |

Head before: `2897908`. Pushed `active-dev` through `deb271a`.

## measure-rls --quick

```json
{"runs":400,"p50_overhead_pct":5.135,"p95_overhead_pct":5.135}
```

## Changes to drafted / polyrepo reference

- Kept monorepo `createRun` harness in SQLite backend tests
- `scope-tables.json` generated from monorepo migrations only (23 instance tables; polyrepo later cutover/outbox tables omitted)
- Workspace package pins left at 0.4.0 (no sibling `file:` install)
- Commit subjects shortened to satisfy 72-char commitlint

## Attack / two-tenant

- Attack cases: **29**, zero foreign rows returned or changed
- Two-tenant shared data cases: leak count 0

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Affected 04-05 suites (data/tenancy/scope/rls/attacks) | pass | 77 pass |
| Full `npm test` (`--test-concurrency=1`) with PG 18 | 569 pass, 0 fail, 1 skipped | — |
| lint / typecheck / brand / plan-ids / deps / routes / boundaries / scope / sqlite-api | pass | — |

## NOT RUN

- `PG_TEST_POOLED_URL` / PgBouncer concurrent migration case (variable unset) — 1 skipped
- `scripts/ci-local.sh` / full `act` gate
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Host cutover wiring of active backend, grants, and scope supplier (later plan)

## Facts for the reader

| Item | Value |
|---|---|
| Head before | `2897908` |
| Last SHA | `deb271a` |
| Next | 04-06 |
