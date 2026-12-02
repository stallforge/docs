# Verdict: spike 16 Managed PostgreSQL probe on two providers

## Hypothesis
On at least two managed PostgreSQL providers (free tiers), a pooled connection URL is detected as pooled and a direct URL as direct, a transaction-scoped advisory lock keeps two migrators apart through the pooled URL, an owner role and a least-privilege runtime role can be created, and extension availability can be recorded.

## Threshold
Check ids from `thresholds.json` (never restated here):

- s16.providers_probed, s16.pooler_detected_correctly_providers, s16.migration_lock_holds_pooled_providers, s16.owner_and_runtime_roles_created_providers, s16.extension_availability_recorded_providers (threshold)
- s16.local_pooler_control_detected (validity)
- s16.session_lock_fails_on_pooled_providers (informational)

## Method
Credentials arrive only as environment variables loaded from a file outside the lab and the documents folder: per provider `A` and `B`, `SPIKE16_<X>_LABEL`, `SPIKE16_<X>_DIRECT_URL`, `SPIKE16_<X>_POOLED_URL`. If any is missing the spike exits 2 (not run). No URL, host name or user name reaches any output file; only counts, booleans, SQLSTATE codes and the provider label do. Pooler detection (`detect-pooler.mjs`) opens five client connections, sets a session variable and reads it back across transactions while interleaving the other clients, and compares backend process ids; it says `pooled` when the backend varies, the variable is lost, or one backend serves several simultaneously open clients, otherwise `direct`. Controls: the same function against the local PostgreSQL (must say `direct`) and against PgBouncer in transaction mode in front of it (must say `pooled`); the PgBouncer image tag comes from the environment variable `SPIKE_PGBOUNCER_IMAGE`, which is set only after its ledger row is approved in `DEPENDENCIES.md`, and its user list is generated at run time with a random password; without an image the control is not run and the spike is INVALID_HARNESS. Per provider: TLS with certificate verification, server version and `max_connections`; both URLs classified; a lock test through the pooled URL with two concurrent migrators (begin, take the transaction-scoped advisory lock, write a start timestamp, wait 1.5 s, write an end timestamp, commit) whose intervals must not overlap, and the same with a session lock as an informational contrast; over the direct URL an owner role and a runtime role with random names and passwords are created through SQL, the runtime role must read and write but not create or drop tables, and everything created is dropped in a `finally` block; extension availability for five extensions with a savepoint-protected create attempt and a `uuidv7()` check; informational probes for named prepared statements, LISTEN and NOTIFY, and per-transaction timeouts on the pooled URL. A per-provider evidence file `providers.json` holds the table by label only.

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
- fs_free_mb: 22904
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 6287faebaaaa8008127af24d4ad4d803080d6674

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s16.providers_probed | threshold | gte | 2 | 2 | providers | true |
| s16.pooler_detected_correctly_providers | threshold | gte | 2 | 2 | providers | true |
| s16.migration_lock_holds_pooled_providers | threshold | gte | 2 | 2 | providers | true |
| s16.owner_and_runtime_roles_created_providers | threshold | gte | 2 | 2 | providers | true |
| s16.extension_availability_recorded_providers | threshold | gte | 2 | 2 | providers | true |
| s16.local_pooler_control_detected | validity | eq | true | true | bool | true |
| s16.session_lock_fails_on_pooled_providers | informational | record | null | 2 | providers | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - two distinct vendors (Supabase + Neon); pooler/lock/roles/extensions held on both; local PgBouncer control detected
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- R-14
- KRN-12
- P-8

## Fallback
The switch accepts an operator-supplied direct URL and, where a provider forbids role creation, two operator-supplied role URLs. A direct URL is required for migration when a pooler is detected.

Fallback triggered: no

## Notes
Two-vendor re-run 2026-12-02 (Supabase + Neon). Local control: direct→direct, pooled→pooled. Supabase: PG 17.12, pooler/lock/roles OK, 5/5 extensions, uuidv7 no, prepared-across-tx no; public-CA verify failed (`SELF_SIGNED_CERT_IN_CHAIN`) while session stayed encrypted. Neon: PG 18.7, pooler/lock/roles OK, 5/5 extensions, uuidv7 yes, prepared-across-tx yes, TLS verified. No fallback.
