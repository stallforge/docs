# Verdict: spike 05 SQLite to PostgreSQL cutover, forced failure and rollback

## Hypothesis
The cutover leaves exactly one authoritative, writable database after any failure, and on success every table matches by checksum.

## Threshold
Check ids from `thresholds.json` (never restated here):

- s05.forced_failure_runs_passed (threshold)
- s05.success_run_table_checksum_mismatches (threshold)
- s05.forced_failure_runs_total (validity)
- s05.failure_kinds_covered (validity)
- s05.strict_tables_reject_wrong_type (validity)
- s05.foreign_keys_enforced (validity)
- s05.copy_seconds (informational)
- s05.write_gate_open_seconds (informational, measured as the time the write gate stayed closed)

## Method
A seeded system store (200 users, 20,000 audit rows, sessions, secrets, plugin rows) is migrated to a scratch PostgreSQL database by the shared cutover stand-in in `lib-cutover/`. Twenty forced-failure runs cover five kinds, four runs each: tamper one PostgreSQL row after the copy (checksum mismatch), delete one PostgreSQL row after the copy (count mismatch), a value that violates the target type mid-copy, terminate the PostgreSQL backend mid-copy, and a throwing verify step. A seeded variant picks the chunk or row for each run. After every failure the harness asserts: SQLite per-table checksums equal the values taken before the run, the boot record is unchanged (active, original generation and provider), PostgreSQL holds no marker and no rows in any copied table, the write gate is lifted and a write is accepted. One success run asserts: per-table checksums match, the boot record shows the next generation with the PostgreSQL provider, a copied session is readable from PostgreSQL, a write to a non-boot table is rejected and a boot-record write is accepted. Each failed success-run assertion other than a table checksum is counted as one extra mismatch in `s05.success_run_table_checksum_mismatches` and listed in the notes, so no failure is silent. Only scratch databases with the `spike_` prefix are created and dropped.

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
- fs_free_mb: 23688
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 5feb752cab86476777110968461c1997bb96d1a4
- postgres_version: 18.7 (Debian 18.7-1.pgdg13+5)

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s05.forced_failure_runs_passed | threshold | eq | 20 | 20 | runs of 20 | true |
| s05.success_run_table_checksum_mismatches | threshold | eq | 0 | 0 | tables | true |
| s05.forced_failure_runs_total | validity | eq | 20 | 20 | runs | true |
| s05.failure_kinds_covered | validity | gte | 5 | 5 | kinds | true |
| s05.strict_tables_reject_wrong_type | validity | eq | true | true | bool | true |
| s05.foreign_keys_enforced | validity | eq | true | true | bool | true |
| s05.copy_seconds | informational | record | null | 0.769 | s | true |
| s05.write_gate_open_seconds | informational | record | null | 1.22 | s | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-24
- SYS-07
- R-16

## Fallback
Attach, write the boot record, restart. The copy is small and the boot path is the same code.

Fallback triggered: no

## Notes
