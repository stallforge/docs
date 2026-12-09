# Verdict: spike 06 Child process: spawn time, IPC latency and lost replies

## Hypothesis
A child per unreviewed plugin starts and answers fast enough that the guardrail is usable, loses no replies under concurrency, and a heap overrun kills the child and not the host.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `s06.spawn_to_ready_p95_ms`
- `s06.handler_roundtrip_p95_ms`
- `s06.sdk_roundtrip_p95_ms`
- `s06.concurrent_handler_calls_lost`
- `s06.concurrent_sdk_calls_lost`
- `s06.child_oom_contained`
- `s06.spawn_samples` (validity)
- `s06.roundtrip_samples` (validity)
- `s06.payload_rows` (validity)
- `s06.concurrent_handler_calls_total` (validity)
- `s06.concurrent_sdk_calls_total` (validity)
- `s06.dropped_reply_control_detected` (validity)
- `s06.node_major` (validity)
- `s06.spawn_to_ready_p50_ms` (informational)
- `s06.handler_roundtrip_p50_ms` (informational)
- `s06.handler_roundtrip_p99_ms` (informational)
- `s06.sdk_roundtrip_p50_ms` (informational)
- `s06.child_rss_mb` (informational)

## Method
1. Load the real child supervisor from the folder named in `RUNTIME_SRC` (`child/supervisor.mjs`). A missing variable writes not-run results and exits 2.
2. Spawn to ready: for each sample build a supervisor, time `start({ activate: false })` up to ready, then stop it.
3. Handler round trip: one active supervisor, 200 warm-up `echoRows` calls, then sequential timed calls that return a 20-row payload (host → child → host, both JSON passes, including heartbeat traffic).
4. SDK round trip: one `sdkTimed` call with the same sample count; samples are measured inside the child around `settings.get`.
5. Concurrency: `Promise.allSettled` over many `echoRows` calls (lost = rejected or wrong shape); one `sdkBurst` (lost = requested minus ok count).
6. Control: copy the child host file, rewrite the single `send` line so every 100th successful `ret` is dropped, run 300 `echoRows` calls with a short call timeout, and count lost replies. The counter must detect at least one loss.
7. Heap: supervisor with a 64 MB heap cap and zero restarts; call `hog`; contained means the call rejected, the host process continued, and `stats().last_exit` shows a signal or a non-zero code.
8. RSS: when `/proc/<pid>/status` exists, record VmRSS of the active child.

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
- fs_free_mb: 16835
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 3a635c0f384b0ca81530b69d8a6d170ba01ef5c5

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s06.spawn_to_ready_p95_ms | threshold | lte | 100 | 41.323913999999974 | ms | true |
| s06.handler_roundtrip_p95_ms | threshold | lte | 2 | 0.21445799999992232 | ms | true |
| s06.sdk_roundtrip_p95_ms | threshold | lte | 2 | 0.08588600000001634 | ms | true |
| s06.concurrent_handler_calls_lost | threshold | eq | 0 | 0 | calls | true |
| s06.concurrent_sdk_calls_lost | threshold | eq | 0 | 0 | calls | true |
| s06.child_oom_contained | threshold | eq | true | true | bool | true |
| s06.spawn_samples | validity | gte | 60 | 60 | samples | true |
| s06.roundtrip_samples | validity | gte | 2000 | 4000 | samples | true |
| s06.payload_rows | validity | eq | 20 | 20 | rows | true |
| s06.concurrent_handler_calls_total | validity | eq | 1000 | 1000 | calls | true |
| s06.concurrent_sdk_calls_total | validity | eq | 400 | 400 | calls | true |
| s06.dropped_reply_control_detected | validity | gte | 1 | 3 | calls | true |
| s06.node_major | validity | gte | 25 | 26 | major version | true |
| s06.spawn_to_ready_p50_ms | informational | record | null | 32.23854700000004 | ms | true |
| s06.handler_roundtrip_p50_ms | informational | record | null | 0.08010699999977078 | ms | true |
| s06.handler_roundtrip_p99_ms | informational | record | null | 0.334414000000379 | ms | true |
| s06.sdk_roundtrip_p50_ms | informational | record | null | 0.03831000000002405 | ms | true |
| s06.child_rss_mb | informational | record | null | 67.10546875 | MB | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-15
- D-101
- TRU-02

## Fallback
If spawn or round trip fails the locked threshold, keep the child path but record the measured cost and make the call timeout and heartbeat numbers relative to it. If replies are lost, the IPC framing is wrong and the runner plan must be fixed before any community plugin is accepted. A FAIL stands for the judge; do not change thresholds or harness numbers to fit.

Fallback triggered: no

## Notes
- Runtime source folder git commit: 0a2a5ae517ad7666e12476fc462fbc592889fbf7
- Informational: spawn p50 32.2 ms; handler round trip p50 0.08 ms, p99 0.33 ms; sdk round trip p50 0.04 ms; child RSS about 67 MB
- Dropped-reply control detected 3 lost calls out of 300 (every 100th ret dropped)
