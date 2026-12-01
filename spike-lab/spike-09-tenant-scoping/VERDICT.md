# Verdict: spike 09 Tenant scoping with per-transaction context, cross-tenant attacks

## Hypothesis
A scoped data layer that injects tenant and store predicates and never lets a plugin send SQL, backed by forced row-level security driven by a per-transaction context, yields zero cross-tenant rows across at least 25 attack cases, and the context costs at most 10% p95 latency against an unscoped baseline.

## Threshold
Check ids from `thresholds.json` (never restated here):

- s09.cross_tenant_rows_leaked, s09.attack_cases_run, s09.raw_sql_rejected_for_plugin, s09.context_overhead_p95_pct (threshold)
- s09.runtime_role_bypasses_rls, s09.rls_forced_on_all_scoped_tables, s09.unscoped_control_leaks (validity)
- s09.rls_only_raw_sql_leaks, s09.overhead_single_statement_pct, s09.overhead_batched_context_pct (informational)

## Method
A scratch database holds schemas `scoped` and `unscoped` with identical tables and data (products, customers, orders, order lines, a declared plugin table, a core users table the plugin did not declare, and a rogue table without scope columns) for two tenants with two stores each, about 100,000 rows. Roles have random names and passwords per run and are dropped at the end: an owner role that owns the tables, and a runtime role (login, no row-level-security bypass, not an owner, data-manipulation grants only) that the data layer uses. In `scoped` every scope-carrying table has forced row-level security with one policy matching tenant and store against the transaction-local context settings (missing-ok form, so an unset context returns no rows) for both reading and writing, and composite indexes lead with tenant and store. The data layer exposes select, insert, update, delete, count and a join along a declared relation, with a small object condition language, whitelisted identifiers, parameters for every value, injected predicates for every table in a statement, scope taken from the context on insert, no scope changes on update, refusal to register a table without scope columns, no raw SQL entry point, and rejection of undeclared core tables. At least 28 attack cases run as a plugin in tenant A against tenant B data; for each case the harness counts foreign rows returned and foreign rows changed (comparing per-table checksums of every other tenant or store taken by the scratch-database administrator before and after, because the owner role is itself subject to the forced policies). The same suite against an unscoped layer without row-level security is the control and must leak. Catalog queries prove the runtime role has no bypass and that row-level security is forced on every scoped table. An informational run shows raw statements by the runtime role without the layer: no context returns zero rows, and a statement that sets the context setting to another tenant leaks. Overhead: transactions of five operations (two reads by id, one filtered list of 20, one insert, one update by id); the baseline arm uses plain statements on `unscoped` with the same shape, no context statement and no injected predicates; five repetitions in ABBA order with 20,000 transactions per arm per repetition and one connection per arm; the metric is the median over repetitions of the p95 overhead percentage. Informational: single-statement overhead and the variant that sends begin and the context statement in one simple-protocol message.

## Environment
- cpu_model: 12th Gen Intel(R) Core(TM) i7-1255U
- cpu_cores: 12
- memory_total_mb: 15218
- os_name: Ubuntu 26.04.1 LTS
- os_release: 7.0.0-44-generic
- kernel: Linux 7.0.0-44-generic
- arch: x64
- node_version: v26.13.0
- in_container: false
- cgroup_memory_limit_mb: null
- cgroup_cpu_max: null
- cgroup_cpu_quota_cores: null
- fs_type: ext2/ext3
- fs_free_mb: 23669
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: cc869d88455d0e617df51e4e861635b141dc5382
- postgres_version: 18.7 (Debian 18.7-1.pgdg13+5)

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s09.cross_tenant_rows_leaked | threshold | eq | 0 | 0 | rows | true |
| s09.attack_cases_run | threshold | gte | 25 | 33 | cases | true |
| s09.raw_sql_rejected_for_plugin | threshold | eq | true | true | bool | true |
| s09.context_overhead_p95_pct | threshold | lte | 10 | 30.94 | percent | false |
| s09.runtime_role_bypasses_rls | validity | eq | false | false | bool | true |
| s09.rls_forced_on_all_scoped_tables | validity | eq | true | true | bool | true |
| s09.unscoped_control_leaks | validity | gte | 1 | 17160 | rows | true |
| s09.rls_only_raw_sql_leaks | informational | record | null | 5000 | rows | true |
| s09.overhead_single_statement_pct | informational | record | null | 212.15 | percent | true |
| s09.overhead_batched_context_pct | informational | record | null | 16.2 | percent | true |

## Verdict
Mechanical verdict: FAIL
Judged verdict: fail - s09.context_overhead_p95_pct=30.94. Pre-agreed fallback: Overhead only: keep app-layer predicate injection as the enforcement, with row-level security as a CI-verified backup.
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- R-22
- MTS-03
- the SDK data API shape

## Fallback
Leak: force row-level security from day one with a least-privilege runtime role, and give the SDK data API a scope parameter. Overhead only: keep app-layer predicate injection as the enforcement, with row-level security as a CI-verified backup.

Fallback triggered: yes, because a threshold failed (the judge confirms)

## Notes
The SDK data API must forbid raw SQL for plugins: a context setting alone can be changed by raw SQL, and the informational rls-only run leaked every foreign row once the context was rewritten. No layer attack case leaked (zero foreign rows across 33 cases); the nearest risk was the raw-SQL context rewrite, not a predicate-injection miss. Context overhead p95 was 30.94% against a 10% threshold, so the overhead-only fallback applies (app-layer injection with RLS as CI backup) pending judge confirmation.
