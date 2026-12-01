# Spike 15: cutover crash matrix with background writers

UNTESTED DRAFT (the run itself is judged by the owner's reviewer).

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

## How to run

Run `node tools/lock-thresholds.mjs --sync 15` once, start PostgreSQL with `bash infra/pg-up.sh`, then `node spike-15-crash-matrix/run.mjs` (full) or `node spike-15-crash-matrix/run.mjs --quick` (smoke, never evidence). Exit codes: 0 completed, 1 harness error, 2 not run.

## Fallback

If the lag fails: mandatory audit pruning before the switch and a smaller copy chunk. If the matrix fails: fix the recovery rules and re-run (the expected outcomes stay as written first).