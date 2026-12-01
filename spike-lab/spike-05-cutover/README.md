# Spike 05: SQLite to PostgreSQL cutover, forced failure and rollback

UNTESTED DRAFT (the run itself is judged by the owner's reviewer).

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

## How to run

Run `node tools/lock-thresholds.mjs --sync 05` once, start PostgreSQL with `bash infra/pg-up.sh`, then `node spike-05-cutover/run.mjs` (full) or `node spike-05-cutover/run.mjs --quick` (smoke, never evidence). Exit codes: 0 completed, 1 harness error, 2 not run.

## Fallback

Attach, write the boot record, restart. The copy is small and the boot path is the same code.