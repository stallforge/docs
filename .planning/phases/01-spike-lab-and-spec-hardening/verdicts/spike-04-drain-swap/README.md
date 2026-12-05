<!-- UNTESTED DRAFT -->
# spike-04-drain-swap

## Hypothesis

Under a sustained 200 requests per second mixed load, the runtime can enable and disable plugins by closing the write gate, draining in-flight work, building and warming a new app, swapping the reference and releasing the old plugin instance, with zero failed reads, zero lost writes, a drain of at most 10 seconds, no live handles left by the old plugin and no duplicated jobs. A loop-blocking plugin and a synchronously throwing plugin are disabled while health stays green.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s04.failed_reads`, `s04.lost_writes`, `s04.drain_seconds_max`
- `s04.loop_block_plugin_disabled`, `s04.sync_throw_plugin_disabled`
- `s04.health_non_200`, `s04.process_exits`
- `s04.live_handles_old_plugin_after_swap`, `s04.duplicate_job_runs`
- `s04.target_rps_achieved_pct`, `s04.swaps_completed`, `s04.total_requests` (validity)
- `s04.write_retries_after_503`, `s04.swap_pause_p95_ms`, `s04.read_p99_ms_during_swap` (informational)

## Method

1. `server.mjs` (a child process of `run.mjs`, so exits are observable) serves a stable handler over `@hono/node-server`. Core routes: `GET /items/:id` (seeded `node:sqlite` file database of 1,000 items), `POST /orders` (needs an `Idempotency-Key` header, inserts one row in a transaction, returns 201), `GET /healthz`. The wrapper counts in-flight requests. The logic lives in `runtime.mjs` so tests can drive it without a listener.
2. Write gate: while closed, `POST` returns 503 with `Retry-After: 1`; reads are always served. `swap` closes the gate, waits until in-flight requests reach zero (timeout 10 seconds, drain time recorded), builds and warms the next app as in the rebuild spike (the pattern is copied, not imported), flips the reference, disposes the removed plugin instances, starts the new ones, and opens the gate. A swap that cannot drain in time counts as a failed drain.
3. Synthetic plugins: `well-behaved` (a route, a recurring job and a long timer, all only through loader-owned registrars; the job writes `(job_id, tick)` with a unique constraint), `loop-blocker` (a hook that busy-loops 2,000 ms once) and `sync-thrower` (a hook that throws on every call).
4. `breaker.mjs`: every hook call goes through `callPlugin` (current plugin tracked with `AsyncLocalStorage`). Three consecutive failures, or one call longer than 500 ms, mark the plugin disabled and remove it from the hook list; the order that triggered it still succeeds with default behavior. A 25 ms drift watchdog attributes long stalls.
5. Load: `lib/loadgen.mjs` runs as a separate process and is open loop: 200 requests per second for 120 seconds, 70% reads and 30% writes with unique idempotency keys; a write that gets 503 waits for `Retry-After` and retries up to 10 times; client timeout 10 seconds. `health-prober.mjs` calls `/healthz` every 100 ms for the whole run.
6. Timeline: a swap every 5 seconds (23 swaps), alternating enable and disable of `well-behaved`; at 40 seconds `sync-thrower` joins and orders flow until it is disabled; at 80 seconds `loop-blocker` joins and one 2-second block is triggered.
7. Checks after the run read the SQLite ledger: failed reads (any read that is not a 200); lost writes (acknowledged with 201 but absent from the table, plus writes that never got a 201 or a clean 503); health probes that were not 200; unexpected server exits; the longest drain; both misbehaving plugins disabled (the loop-blocker within one second after its block ended); duplicate `(job_id, tick)` rows; and the largest number of timers left over after a swap (the registrar-owned count of each removed instance plus the difference between the active timer count and the baseline plus what the current instances own).

## How to run

```bash
cd "$LAB"
node tools/lock-thresholds.mjs --sync 04
node --test "spike-04-drain-swap/*.test.mjs"
node spike-04-drain-swap/run.mjs
node tools/write-verdict.mjs --spike 04
```

A full run takes a little over two minutes. Run it on an otherwise idle machine. The live handle check counts reference-counted `Timeout` entries of `process.getActiveResourcesInfo()`; if it shows a difference while no registrar owns anything, treat that as a harness fault (noise from another timer), not a design failure, and say so in the notes.

## Fallback

Same as the rebuild spike: restart-to-activate through the same `buildApp(state)`. The write gate stays for migration and maintenance mode.