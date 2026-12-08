# spike-06-child-ipc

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

## How to run

```bash
cd "$LAB"
export RUNTIME_SRC=/path/to/runtime/src
node spike-06-child-ipc/run.mjs --quick
node --test spike-06-child-ipc/child.test.mjs lib/runtime-src.test.mjs
node spike-06-child-ipc/run.mjs
node tools/write-verdict.mjs --spike 06
node tools/verify-verdicts.mjs --spike 06 --require-ran
```

Record the runtime source folder git commit in the verdict Notes after the run. The lab verdict records the lab commit only.

## Fallback

If spawn or round trip fails the locked threshold, keep the child path but record the measured cost and make the call timeout and heartbeat numbers relative to it. If replies are lost, the IPC framing is wrong and the runner plan must be fixed before any community plugin is accepted. A FAIL stands for the judge; do not change thresholds or harness numbers to fit.
