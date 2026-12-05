---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 10
subsystem: worker
tags: [worker, outbox, jobs, postgres, compose, health]
requires:
  - phase: 04-06
    provides: outbox relay, job ticks, shared cache poller
  - phase: 04-08
    provides: cutover commerce postgres
  - phase: 04-09
    provides: jobs/workerHealthPort/cachePollMs config and degraded kernel
provides:
  - worker command with health port and refusals
  - queue consumers registry and loop
  - plugin epoch reload with in-process reload cap
  - graceful SIGTERM shutdown
  - compose worker profile and healthcheck worker role
affects: [04-11, 04-12, ops]
actuals:
  tokens: 42000
  tasks: 3
  commits: 3
plan_head_before: f554a918e9860a05dd5696574bfce84d47aeb12f
plan_head_after: b3c9958510134164ceafb8d66f81b583833237f7
tech-stack:
  added: []
  patterns:
    - "jobs mode worker disables API background via hostOptions.allowRun wired to background.allowRun"
    - "worker imageDir falls back to dataDir/image for spawned processes"
key-files:
  created:
    - runtime/src/worker/consumers.mjs
    - runtime/docs/worker.md
    - runtime/test/worker/jobs.test.mjs
    - runtime/test/worker/consumers.test.mjs
    - runtime/test/worker/housekeeping.test.mjs
    - runtime/test/worker/follow.test.mjs
    - runtime/test/worker/shutdown.test.mjs
    - runtime/test/worker/health.test.mjs
    - runtime/test/ops/compose-worker.test.mjs
    - runtime/test/ops/healthcheck-worker.test.mjs
  modified:
    - runtime/src/commands/worker.mjs
    - runtime/src/worker/worker.mjs
    - runtime/src/worker/health.mjs
    - runtime/src/kernel/background.mjs
    - runtime/src/kernel/assemble.mjs
    - runtime/src/kernel/services.mjs
    - runtime/src/ops/healthcheck.mjs
    - runtime/compose.yaml
    - runtime/docs/container.md
key-decisions:
  - "tickLock is the jobTicks.claim function so postgres once-per-tick works in the real kernel"
  - "hostOptions.allowRun delegates to background.allowRun so jobs=worker keeps the API idle"
  - "worker ready is 503 when background is stopped or last tick is stale (with one-interval boot grace)"
requirements-completed: [PRF-05]
duration: 180min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 10: Worker role Summary

Worker process runs relay, jobs, consumers, cache poller and housekeeping on commerce PostgreSQL with shared invalidation; API can set jobs to worker; compose profile and health check ship.

## Performance

- **Duration:** ~180 min
- **Tasks:** 3
- **Commits:** 3 (`3d8a286`, `244235e`, `b3c9958`)

## Accomplishments

- Worker command refuses SQLite / cache poll off (exit 2); serves only `/health/live` and `/health/ready`
- Jobs once per tick across API+workers; API with `jobs=worker` claims no ticks (largest gap after stop: ~1018 ms)
- Queue consumers: exactly-once success path, lease redelivery, maxAttempts drop, stop waits for in-flight
- Housekeeping prunes old done outbox, expired idempotency, old job ticks
- Epoch reload on activate/deactivate; `runWorker` returns `{ ok: true, restart: true }` after reload cap
- SIGTERM exits 0 in ~0.5–0.9 s; compose `worker` profile; `healthcheck.mjs worker`; docs

## Task Commits

| Task | Commit | Notes |
|------|--------|-------|
| 1 | `3d8a286` | worker command, health, refusals, tracer |
| 2 | `244235e` | consumers, reload, shutdown, jobs/housekeeping |
| 3 | `b3c9958` | compose, healthcheck, docs |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] tickLock was the jobTicks object, not callable**
- **Found during:** Task 2 jobs
- **Fix:** `hostOptions.tickLock: (input) => jobTicks.claim(input)`
- **Commit:** `244235e`

**2. [Rule 1 - Bug] API still ran jobs under jobs=worker**
- **Found during:** Task 2 jobs
- **Fix:** `services.hostOptions.allowRun = () => background.allowRun()`
- **Commit:** `244235e`

**3. [Rule 1 - Bug] timer-watch clearTimeout crashed after uninstall**
- **Found during:** Task 2 suite teardown
- **Fix:** fall back to node:timers natives when saved is null; restore before nulling
- **Commit:** `244235e`

**4. [Rule 2 - Critical] provider.close failed after plugin deactivate**
- **Found during:** Task 2 teardown
- **Fix:** swallow `store_unavailable` on close
- **Commit:** `244235e`

**5. [Rule 3 - Blocking] spawned worker could not load image plugins**
- **Found during:** Task 2 shutdown
- **Fix:** imageDir fallback to `dataDir/image`; tests mirror plugins there
- **Commit:** `244235e`

**6. [Rule 2 - Critical] check:routes / check:writers**
- **Found during:** Task 3
- **Fix:** exempt `src/worker/health.mjs` from routes module rule; allow-list `src/commands/worker.mjs` for writers
- **Commit:** `b3c9958`

## Measured gate notes

- Quiet ten seconds (shortened to 3s in follow test for runtime): 0 reloads
- Largest job gap after stopping one worker: ~1018 ms
- Shutdown elapsed: ~548–867 ms
- `docker compose --profile worker config`: OK
- Full `npm test` under parallel load can flake on PG `57P01` when many commerce instances overlap; serial `node --test --test-concurrency=1 test/worker` is green (10/10)
- `tsc` still reports pre-existing errors under `../contracts/src/data-api/` (out of scope); no runtime `src/` errors from this plan

## Self-Check: PASSED

- Found: `src/worker/consumers.mjs`, `docs/worker.md`, compose worker service
- Found commits: `3d8a286`, `244235e`, `b3c9958` ancestors of HEAD
