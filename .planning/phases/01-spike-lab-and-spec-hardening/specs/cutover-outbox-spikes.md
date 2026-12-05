# Spec: cutover, crash matrix and outbox spikes

Read `00-common.md` first. Thresholds are in `thresholds.json` (sections `05`, `15`, `14`). Dependencies: `pg` 8.23.1 (the PostgreSQL driver, lab only), Node built-in `node:sqlite`. PostgreSQL 18 runs from `infra/pg-up.sh`. The cutover code shared by spikes 05 and 15 lives in `$LAB/lib-cutover/`.

## Shared cutover stand-in: `$LAB/lib-cutover/`

A throwaway implementation of the eight-step migrate-and-swap, large enough to test the design. Do not make it clever.

- System schema, written once for both engines (`schema.mjs`). SQLite tables are `STRICT` and every connection runs `PRAGMA foreign_keys = ON`. Tables: `users`, `roles`, `policies` (foreign key to roles), `role_assignments` (foreign keys to users and roles), `sessions` (foreign key to users; token stored as a hash), `settings`, `secrets` (nonce and ciphertext as BLOB), `plugin_registry`, `audit_entries` (id, at, actor, action, target, before_json, after_json, store_id), `rate_limit_counters`, `lockouts`, `scheduler_ticks`, and a single-row `boot_record` (provider, connection_ref, generation, state of `active`, `migrating` or `retired`, migration_id, source_checksum, target_checksum). Identifiers are UUIDv7 text in SQLite and `uuid` in PostgreSQL.
- Explicit type map (no generic converter): SQLite 0 and 1 to `boolean`, ISO-8601 UTC text to `timestamptz`, JSON text to `jsonb`, BLOB to `bytea`, text ids to `uuid`.
- Canonical row serialization for checksums (the same function shape on both sides): rows ordered by primary key; each row becomes a JSON array of its column values in schema order, with booleans as `true` or `false`, timestamps as UTC ISO text with milliseconds and `Z`, JSON with sorted keys, bytes as lowercase hex, uuids lowercase, integers as decimal strings; lines joined with a newline; SHA-256 per table.
- `adapter.mjs`: the only module that holds the SQLite handle. It exposes `systemWrite(fn)` (checks the write gate; when the gate is closed it throws `GateClosed`) and read functions. The raw handle is never exported.
- `cutover.mjs`: functions for the eight steps from the design (1 schema on PostgreSQL, 2 write gate, 3 drain, 4 copy in chunks of 2,000 rows with a `setImmediate` yield between chunks, 5 verify row counts and per-table checksums, 6 identifiers (no sequences exist; the step still runs its check), 7 swap, 8 rollback) with an optional hook `onStep(name, phase)` used for failure and kill injection. Boot record handling: step 2 sets state `migrating` with a migration id; step 7 writes provider, generation plus one, and state `active` in one SQLite transaction after writing a reverse marker row (instance id, generation, state `pending`) into PostgreSQL; afterwards a PostgreSQL step promotes the marker to `active`. After the swap every system-store connection sets `PRAGMA query_only = ON` except one dedicated boot-record connection, which the adapter restricts in code to the `boot_record` table.
- `recover.mjs`: `bootRecover()` implements the expected outcomes table below.
- `seed.mjs`: deterministic seeding from a seed number (`lib/rng.mjs`); sizes are parameters.

## Spike 05: cutover with forced verification failure and rollback

Hypothesis: the cutover leaves exactly one authoritative, writable database after any failure, and on success every table matches by checksum.

Method (folder `spike-05-cutover/`): seed a modest data set (200 users, 20,000 audit rows, sessions, secrets, plugin rows). Run the cutover 20 times with a forced failure, covering at least five kinds, four runs each: tamper one PostgreSQL row after the copy (checksum mismatch), delete one PostgreSQL row after the copy (count mismatch), inject a value that violates the target type mid-copy, terminate the PostgreSQL backend mid-copy, make the verify step throw. After each forced failure assert all of: the SQLite per-table checksums equal the values taken before the run, the boot record is `active` with the original generation and provider, PostgreSQL holds zero rows in every copied table and no marker, and the write gate is lifted (a write through `systemWrite` is accepted). Run the success path once and assert: per-table checksums match (`s05.success_run_table_checksum_mismatches` is the number of mismatching tables), the boot record shows the next generation with the PostgreSQL provider, a copied session is readable from PostgreSQL, a write to a non-boot table through the adapter is rejected, and a boot-record write is accepted. Validity: a wrong-typed insert into a `STRICT` table fails, a foreign-key violation fails, at least five failure kinds were covered.

## Spike 15: cutover crash matrix with background writers

Hypothesis: a SIGKILL at every step of the cutover, followed by a boot-time recovery, always ends with exactly one writable database and no lost acknowledged write, and copying a 1,000,000-row audit table in chunks keeps event-loop lag at or below 250 ms (p99).

Write `spike-15-crash-matrix/expected-outcomes.md` **before** any code and do not change it afterwards. It must contain the rows below (copy them; add detail, never change the outcome):

| Kill point | Where the child is stopped | Expected state found at boot | Recovery action | Authoritative database after recovery |
|---|---|---|---|---|
| K1 | Schema half created on PostgreSQL (a `preparing` marker with generation plus one exists) | SQLite boot record `active` at generation n | Orphan marker with a higher generation and state `preparing`: drop the partial PostgreSQL schema and marker | SQLite, writable |
| K2 | Gate closed, boot record `migrating` written | `migrating` at generation n | Roll back: drop PostgreSQL data and marker, set `active`, lift gate | SQLite |
| K3 | During drain | `migrating` | Same as K2 | SQLite |
| K4 | After chunk 10 of the audit table was copied | `migrating`, partial PostgreSQL data | Same as K2 | SQLite |
| K5 | After the copy, before verification finished | `migrating`, full copy unverified | Same as K2 (an unverified copy is never trusted) | SQLite |
| K6 | After verification, before the identifier step | `migrating` | Same as K2 | SQLite |
| K7a | Swap started, before the SQLite boot-record transaction commits | `migrating`, PostgreSQL marker `pending` | Same as K2 (the SQLite boot record is the commit point) | SQLite |
| K7b | After the boot-record transaction committed, before the gate lifted | provider PostgreSQL, generation n plus one, `active`, marker `pending` | Promote the marker to `active`; set SQLite `query_only` except the boot record; lift gate | PostgreSQL, writable |
| K8 | Rollback after one PostgreSQL table was dropped (the cutover was failing for another reason) | `migrating` with partial data | Finish the rollback: drop the rest, set `active`, lift gate | SQLite |

Method (folder `spike-15-crash-matrix/`):

1. The cutover runs in a child process. At each kill point the child sends an IPC message naming the point and then blocks forever; the parent sends SIGKILL and starts `bootRecover()` in a fresh process, then checks the table's expected outcome.
2. At least five background writer loops run in the child through `systemWrite`: session last-seen updates, rate-limit counter increments, lockout records, audit entries for rejected requests, and scheduler ticks. A writer that sees `GateClosed` backs off and retries. Every acknowledged write is reported to the parent over IPC. "Data loss" means an acknowledged write that is absent from the authoritative database after recovery (`s15.data_loss_events`); writes rejected by the closed gate are not acknowledged and not counted.
3. Run each of the nine kill points three times on a 50,000-row audit seed (27 runs), and K4 once more on the 1,000,000-row seed. Each run also checks: exactly one database accepts writes after recovery, the other refuses them, and per-table checksums of the authoritative database equal the checksums of the source (for PostgreSQL authority) or of the pre-run state plus acknowledged writes (for SQLite authority).
4. Lag measurement: a separate full cutover of the 1,000,000-row seed (deterministic bulk seed in chunks) measures event-loop delay with `monitorEventLoopDelay` (p99, converted to milliseconds) while a local health endpoint on the same loop is probed every 50 ms; record both. Record the copy duration.
5. Ungated-writer detection (validity): a test shows that a deliberately ungated write path (a function using a raw SQLite handle) is caught by `ungated-writer.test.mjs`, which scans the adapter's consumers for any use of a raw handle and for `systemWrite` bypasses. A second test shows a new writer added without `systemWrite` fails that scan.
6. Validity: nine kill points, at least 27 runs, at least 1,000,000 audit rows seeded, at least five writers active, STRICT tables and foreign keys on.

## Spike 14: outbox concurrency on PostgreSQL

Hypothesis: with 50 concurrent writers holding transactions open for random 1 to 500 ms, a claim-by-status dispatcher using `FOR UPDATE SKIP LOCKED` delivers every committed event once or more, never skips one, delivers per entity in version order, and keeps p95 lag at or below 2 seconds; a naive "id greater than the last seen id" reader does skip events (the control).

Method (folder `spike-14-outbox/`), PostgreSQL 18 with `track_commit_timestamp = on` (check it at start; otherwise exit 2):

1. Schema: `entities (id uuid primary key, version bigint not null default 0)` seeded with 10,000 rows; `outbox (id bigserial primary key, entity_id uuid not null, entity_version bigint not null, type text not null, payload jsonb not null, status text not null default 'pending', txid xid8 not null default pg_current_xact_id(), created_at timestamptz not null default clock_timestamp(), unique (entity_id, entity_version))` with indexes on `(status, id)` where status is pending and on `(entity_id, entity_version)`; `deliveries (delivery_seq bigserial primary key, outbox_id bigint not null, entity_id uuid not null, entity_version bigint not null, delivered_at timestamptz not null default clock_timestamp(), worker int not null)`.
2. Writers: 50 asynchronous workers, one connection each. Each loop: begin; pick 5 to 40 distinct entities (5% of entities are "hot" and are picked 30% of the time), sorted by id; for each, `update entities set version = version + 1 where id = $1 returning version` and insert an outbox row carrying that version; sleep a random 1 to 500 ms while the transaction is open; commit. Retry on SQLSTATE 40P01. Stop when at least 1,000,000 events are committed.
3. Naive reader (control): polls `where id > last order by id limit 500` and advances `last`; at the end the set of committed ids it never saw is `s14.naive_cursor_skips` (validity: at least 1).
4. Dispatcher variant `claim_by_status` (the one under test): four workers; each loop begins a transaction and selects up to 200 rows `where status = 'pending'` and no row of the same entity with a lower version has a status other than `done`, ordered by id, `for update skip locked`; inserts one `deliveries` row per claimed row; sets them `done`; commits.
5. Checks after the writers stop and the dispatcher drains (bounded wait of 120 s): `skipped_events` is committed events minus distinct delivered events; `entity_order_violations` counts entities where the first delivery of version v plus one has a smaller delivery sequence than the first delivery of version v; `dispatcher_lag_p95_ms` is the 95th percentile of delivery time minus `pg_xact_commit_timestamp(xmin)` of the outbox row, taken over deliveries made while writers were running. Record events per second and the drain time after the writers stop.
6. If any threshold fails, run the same harness with `--variant xmin` (the transaction-id horizon variant: deliver rows whose `txid` is below `pg_snapshot_xmin(pg_current_snapshot())`, ordered by entity version within each batch) and store its output as `results-xmin.json`; that result is evidence for the fallback and never replaces `results.json`.
