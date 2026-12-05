# Spike 14: outbox concurrency on PostgreSQL

UNTESTED DRAFT (the run itself is judged by the owner's reviewer).

## Hypothesis

With 50 concurrent writers holding transactions open for random 1 to 500 ms, a claim-by-status dispatcher using `FOR UPDATE SKIP LOCKED` delivers every committed event once or more, never skips one, delivers per entity in version order, and keeps p95 lag at or below 2 seconds; a naive "id greater than the last seen id" reader does skip events (the control).

## Threshold

Check ids from `thresholds.json` (never restated here):

- s14.skipped_events, s14.entity_order_violations, s14.dispatcher_lag_p95_ms (threshold)
- s14.events_committed, s14.writers, s14.naive_cursor_skips (validity)
- s14.dispatcher_variant, s14.events_per_second, s14.drain_seconds_after_writers_stop (informational)

## Method

PostgreSQL 18 with `track_commit_timestamp = on` (checked at start; otherwise the spike exits 2). Schema: `entities` (10,000 rows), `outbox` (bigserial id, entity id and version unique together, status, `txid xid8`, created time), `deliveries` (sequence, outbox id, entity id and version, delivered time, worker). One extra column, `deliveries.committed_at`, stores the commit timestamp of the inserting transaction, read before the row is marked done (marking it done replaces the row version and its commit timestamp). Fifty writers, one connection each, loop: begin, pick 5 to 40 distinct entities (5 percent hot entities are picked 30 percent of the time) sorted by id, bump each entity version and insert an outbox row carrying it, sleep 1 to 500 ms with the transaction open, commit; deadlocks are retried. Writers stop once at least 1,000,000 events are committed. A naive reader polls by id greater than the last seen id (control). Four dispatcher workers claim up to 200 pending rows per transaction whose lower-versioned siblings are all done, with `FOR UPDATE SKIP LOCKED`, insert one delivery per claimed row and mark them done. After the writers stop the harness waits at most 120 seconds for the dispatcher to drain. Skipped events are committed outbox ids with no delivery. Order violations are entities whose first delivery of version v plus one has a smaller delivery sequence than the first delivery of version v. Lag is delivery time minus the commit timestamp, 95th percentile over deliveries made while writers were running. If any threshold fails, run `node spike-14-outbox/run.mjs --variant xmin` (transaction-id horizon variant, same sibling rule) and keep its output as `results-xmin.json`; that file is fallback evidence and never replaces `results.json`.

## How to run

Run `node tools/lock-thresholds.mjs --sync 14` once, start PostgreSQL with `bash infra/pg-up.sh`, then `node spike-14-outbox/run.mjs` (full, long running) or `node spike-14-outbox/run.mjs --quick` (smoke, never evidence). Exit codes: 0 completed, 1 harness error, 2 not run.

## Fallback

Switch the dispatcher to the transaction-id horizon variant; logical decoding stays a later option. The verdict is `revised`.