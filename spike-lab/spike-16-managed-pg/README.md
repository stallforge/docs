# Spike 16: managed PostgreSQL probe on two providers

UNTESTED DRAFT (the run itself is judged by the owner's reviewer).

## Hypothesis

On at least two managed PostgreSQL providers (free tiers), a pooled connection URL is detected as pooled and a direct URL as direct, a transaction-scoped advisory lock keeps two migrators apart through the pooled URL, an owner role and a least-privilege runtime role can be created, and extension availability can be recorded.

## Threshold

Check ids from `thresholds.json` (never restated here):

- s16.providers_probed, s16.pooler_detected_correctly_providers, s16.migration_lock_holds_pooled_providers, s16.owner_and_runtime_roles_created_providers, s16.extension_availability_recorded_providers (threshold)
- s16.local_pooler_control_detected (validity)
- s16.session_lock_fails_on_pooled_providers (informational)

## Method

Credentials arrive only as environment variables loaded from a file outside the lab and the documents folder: per provider `A` and `B`, `SPIKE16_<X>_LABEL`, `SPIKE16_<X>_DIRECT_URL`, `SPIKE16_<X>_POOLED_URL`. If any is missing the spike exits 2 (not run). No URL, host name or user name reaches any output file; only counts, booleans, SQLSTATE codes and the provider label do. Pooler detection (`detect-pooler.mjs`) opens five client connections, sets a session variable and reads it back across transactions while interleaving the other clients, and compares backend process ids; it says `pooled` when the backend varies, the variable is lost, or one backend serves several simultaneously open clients, otherwise `direct`. Controls: the same function against the local PostgreSQL (must say `direct`) and against PgBouncer in transaction mode in front of it (must say `pooled`); the PgBouncer image tag comes from the environment variable `SPIKE_PGBOUNCER_IMAGE`, which is set only after its ledger row is approved in `DEPENDENCIES.md`, and its user list is generated at run time with a random password; without an image the control is not run and the spike is INVALID_HARNESS. Per provider: TLS with certificate verification, server version and `max_connections`; both URLs classified; a lock test through the pooled URL with two concurrent migrators (begin, take the transaction-scoped advisory lock, write a start timestamp, wait 1.5 s, write an end timestamp, commit) whose intervals must not overlap, and the same with a session lock as an informational contrast; over the direct URL an owner role and a runtime role with random names and passwords are created through SQL, the runtime role must read and write but not create or drop tables, and everything created is dropped in a `finally` block; extension availability for five extensions with a savepoint-protected create attempt and a `uuidv7()` check; informational probes for named prepared statements, LISTEN and NOTIFY, and per-transaction timeouts on the pooled URL. A per-provider evidence file `providers.json` holds the table by label only.

## How to run

Run `node tools/lock-thresholds.mjs --sync 16` once. Load the provider variables in the shell (`set -a; . ~/.config/spike-lab/spike16.env; set +a`), start the local PostgreSQL with `bash infra/pg-up.sh`, set `SPIKE_PGBOUNCER_IMAGE` to the approved image reference, then `node spike-16-managed-pg/run.mjs`. Exit codes: 0 completed, 1 harness error, 2 not run.

## Fallback

The switch accepts an operator-supplied direct URL and, where a provider forbids role creation, two operator-supplied role URLs. A direct URL is required for migration when a pooler is detected.