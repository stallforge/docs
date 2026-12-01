# Verdict: spike 15 Cutover crash matrix with background writers and a large audit table

## Hypothesis
A SIGKILL at every step of the cutover, followed by a boot-time recovery, always ends with exactly one writable database and no lost acknowledged write, and copying a 1,000,000-row audit table in chunks keeps event-loop lag at or below 250 ms (p99).

## Threshold
Check ids from `thresholds.json` (never restated here):

- s15.kill_points_passed (threshold)
- s15.data_loss_events (threshold)
- s15.event_loop_lag_p99_ms (threshold)
- s15.kill_points_total, s15.total_runs, s15.audit_rows_seeded, s15.background_writers_active, s15.ungated_writer_detected_by_test (validity)
- s15.copy_seconds_1m_rows, s15.health_probe_p99_ms_during_copy (informational)

## Method
`expected-outcomes.md` was written before any code and is never edited; the harness reads its last column to decide which database must be authoritative. The cutover runs in a child process with STRICT tables and foreign keys on, while five background writer loops write through the gate-aware writer (session last-seen updates, rate-limit counters, lockout records, audit entries for rejected requests, scheduler ticks) and report every acknowledged write over IPC. At each of nine kill points the child announces the point and blocks, the parent sends SIGKILL, and a fresh process runs the boot recovery. Each of the nine kill points runs three times on a 50,000-row audit seed (27 runs), and K4 runs once more on a 1,000,000-row seed. After each recovery the harness checks the expected authority, that exactly one database accepts a write and the other refuses it, that no acknowledged write is missing from the authoritative database (data loss events), checksums as described in the expected outcomes, and that a second recovery changes nothing. A separate full cutover of the 1,000,000-row seed runs in one process with `monitorEventLoopDelay` (p99 converted to milliseconds) while a local health endpoint on the same loop is probed every 50 ms; the copy duration is recorded. A static scan test proves that a deliberately ungated writer and a newly added writer without the gate-aware call are caught. Only scratch databases with the `spike_` prefix are used.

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
- fs_free_mb: 23687
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 5feb752cab86476777110968461c1997bb96d1a4
- postgres_version: 18.7 (Debian 18.7-1.pgdg13+5)

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s15.kill_points_passed | threshold | eq | 9 | 9 | kill points of 9 | true |
| s15.data_loss_events | threshold | eq | 0 | 0 | events | true |
| s15.event_loop_lag_p99_ms | threshold | lte | 250 | 25.04 | ms | true |
| s15.kill_points_total | validity | eq | 9 | 9 | kill points | true |
| s15.total_runs | validity | gte | 27 | 28 | runs | true |
| s15.audit_rows_seeded | validity | gte | 1000000 | 1000000 | rows | true |
| s15.background_writers_active | validity | gte | 5 | 5 | writers | true |
| s15.ungated_writer_detected_by_test | validity | eq | true | true | bool | true |
| s15.copy_seconds_1m_rows | informational | record | null | 51.62 | s | true |
| s15.health_probe_p99_ms_during_copy | informational | record | null | 87.91 | ms | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-24
- SYS-07
- SYS-08
- P-7

## Fallback
If the lag fails: mandatory audit pruning before the switch and a smaller copy chunk. If the matrix fails: fix the recovery rules and re-run (the expected outcomes stay as written first).

Fallback triggered: no

## Notes
