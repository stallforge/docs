# Spike 09: tenant scoping with per-transaction context

UNTESTED DRAFT (the run itself is judged by the owner's reviewer).

## Hypothesis

A scoped data layer that injects tenant and store predicates and never lets a plugin send SQL, backed by forced row-level security driven by a per-transaction context, yields zero cross-tenant rows across at least 25 attack cases, and the context costs at most 10% p95 latency against an unscoped baseline.

## Threshold

Check ids from `thresholds.json` (never restated here):

- s09.cross_tenant_rows_leaked, s09.attack_cases_run, s09.raw_sql_rejected_for_plugin, s09.context_overhead_p95_pct (threshold)
- s09.runtime_role_bypasses_rls, s09.rls_forced_on_all_scoped_tables, s09.unscoped_control_leaks (validity)
- s09.rls_only_raw_sql_leaks, s09.overhead_single_statement_pct, s09.overhead_batched_context_pct (informational)

## Method

A scratch database holds schemas `scoped` and `unscoped` with identical tables and data (products, customers, orders, order lines, a declared plugin table, a core users table the plugin did not declare, and a rogue table without scope columns) for two tenants with two stores each, about 100,000 rows. Roles have random names and passwords per run and are dropped at the end: an owner role that owns the tables, and a runtime role (login, no row-level-security bypass, not an owner, data-manipulation grants only) that the data layer uses. In `scoped` every scope-carrying table has forced row-level security with one policy matching tenant and store against the transaction-local context settings (missing-ok form, so an unset context returns no rows) for both reading and writing, and composite indexes lead with tenant and store. The data layer exposes select, insert, update, delete, count and a join along a declared relation, with a small object condition language, whitelisted identifiers, parameters for every value, injected predicates for every table in a statement, scope taken from the context on insert, no scope changes on update, refusal to register a table without scope columns, no raw SQL entry point, and rejection of undeclared core tables. At least 28 attack cases run as a plugin in tenant A against tenant B data; for each case the harness counts foreign rows returned and foreign rows changed (comparing per-table checksums of every other tenant or store taken by the scratch-database administrator before and after, because the owner role is itself subject to the forced policies). The same suite against an unscoped layer without row-level security is the control and must leak. Catalog queries prove the runtime role has no bypass and that row-level security is forced on every scoped table. An informational run shows raw statements by the runtime role without the layer: no context returns zero rows, and a statement that sets the context setting to another tenant leaks. Overhead: transactions of five operations (two reads by id, one filtered list of 20, one insert, one update by id); the baseline arm uses plain statements on `unscoped` with the same shape, no context statement and no injected predicates; five repetitions in ABBA order with 20,000 transactions per arm per repetition and one connection per arm; the metric is the median over repetitions of the p95 overhead percentage. Informational: single-statement overhead and the variant that sends begin and the context statement in one simple-protocol message.

## How to run

Run `node tools/lock-thresholds.mjs --sync 09` once, start PostgreSQL with `bash infra/pg-up.sh`, then `node spike-09-tenant-scoping/run.mjs` (full) or `node spike-09-tenant-scoping/run.mjs --quick` (smoke, never evidence). Exit codes: 0 completed, 1 harness error, 2 not run.

## Fallback

Leak: force row-level security from day one with a least-privilege runtime role, and give the SDK data API a scope parameter. Overhead only: keep app-layer predicate injection as the enforcement, with row-level security as a CI-verified backup.