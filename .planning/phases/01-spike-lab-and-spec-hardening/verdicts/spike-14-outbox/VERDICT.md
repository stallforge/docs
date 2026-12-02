# Verdict: spike 14 Outbox concurrency on PostgreSQL

## Hypothesis
With 50 concurrent writers holding transactions open for random 1 to 500 ms, a claim-by-status dispatcher using `FOR UPDATE SKIP LOCKED` delivers every committed event once or more, never skips one, delivers per entity in version order, and keeps p95 lag at or below 2 seconds; a naive "id greater than the last seen id" reader does skip events (the control).

## Threshold
Check ids from `thresholds.json` (never restated here):

- s14.skipped_events, s14.entity_order_violations, s14.dispatcher_lag_p95_ms (threshold)
- s14.events_committed, s14.writers, s14.naive_cursor_skips (validity)
- s14.dispatcher_variant, s14.events_per_second, s14.drain_seconds_after_writers_stop (informational)

## Method
PostgreSQL 18 with `track_commit_timestamp = on` (checked at start; otherwise the spike exits 2). Schema: `entities` (10,000 rows), `outbox` (bigserial id, entity id and version unique together, status, `txid xid8`, created time), `deliveries` (sequence, outbox id, entity id and version, delivered time, worker). One extra column, `deliveries.committed_at`, stores the commit timestamp of the inserting transaction, read before the row is marked done (marking it done replaces the row version and its commit timestamp). Fifty writers, one connection each, loop: begin, pick 5 to 40 distinct entities (5 percent hot entities are picked 30 percent of the time) sorted by id, bump each entity version and insert an outbox row carrying it, sleep 1 to 500 ms with the transaction open, commit; deadlocks are retried. Writers stop once at least 1,000,000 events are committed. A naive reader polls by id greater than the last seen id (control). Four dispatcher workers claim up to 200 pending rows per transaction whose lower-versioned siblings are all done, with `FOR UPDATE SKIP LOCKED`, insert one delivery per claimed row and mark them done. After the writers stop the harness waits at most 120 seconds for the dispatcher to drain. Skipped events are committed outbox ids with no delivery. Order violations are entities whose first delivery of version v plus one has a smaller delivery sequence than the first delivery of version v. Lag is delivery time minus the commit timestamp, 95th percentile over deliveries made while writers were running. If any threshold fails, run `node spike-14-outbox/run.mjs --variant xmin` (transaction-id horizon variant, same sibling rule) and keep its output as `results-xmin.json`; that file is fallback evidence and never replaces `results.json`.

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
- fs_free_mb: 23446
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 5feb752cab86476777110968461c1997bb96d1a4
- postgres_version: 18.7 (Debian 18.7-1.pgdg13+5)

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s14.skipped_events | threshold | eq | 0 | 0 | events | true |
| s14.entity_order_violations | threshold | eq | 0 | 0 | violations | true |
| s14.dispatcher_lag_p95_ms | threshold | lte | 2000 | 70.6 | ms | true |
| s14.events_committed | validity | gte | 1000000 | 1001253 | events | true |
| s14.writers | validity | eq | 50 | 50 | writers | true |
| s14.naive_cursor_skips | validity | gte | 1 | 765678 | events | true |
| s14.dispatcher_variant | informational | record | null | claim_by_status | claim_by_status or xmin_horizon | true |
| s14.events_per_second | informational | record | null | 542.3 | events/s | true |
| s14.drain_seconds_after_writers_stop | informational | record | null | 0.21 | s | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-17
- KRN-07
- P-5

## Fallback
Switch the dispatcher to the transaction-id horizon variant; logical decoding stays a later option. The verdict is `revised`.

Fallback triggered: no

## Notes
