---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 04
subsystem: http
tags: [gate, swap, hot-activation, maintenance, ajv-cache]
requires:
  - phase: 04-03
    provides: active store proxy and image pin checks
provides:
  - write gate with maintenance and swap holds
  - stable fetch handler and hot plugin activation
  - Ajv compile cache across layer rebuilds
  - bundle hash / load-key audit and builder boundary rule
affects: [04-08, 04-09, 04-10, 04-11]
actuals:
  tokens: 22697
  tasks: 4
  commits: 4
plan_head_before: aec85974e69a3bb299af95414acca2a0ba54de0b
plan_head_after: 17ff535adf901cca74f8b43ead8fe3e3f5eae1df
tech-stack:
  added: []
  patterns:
    - stable swap handler with gated replace
    - gateExempt only for maintenance holds
    - module-level Ajv compile cache
key-files:
  created:
    - runtime/src/gate/gate.mjs
    - runtime/src/gate/maintenance.mjs
    - runtime/src/gate/maintenance.routes.mjs
    - runtime/src/http/swap.mjs
    - runtime/src/plugin-admin/activation.mjs
    - runtime/src/plugin-admin/activation.routes.mjs
    - runtime/docs/hot-activation.md
    - runtime/test/http/hot-activation.test.mjs
    - runtime/test/http/swap.test.mjs
    - runtime/test/http/swap-load.test.mjs
    - runtime/test/loader/bundle-audit.test.mjs
  modified:
    - runtime/src/kernel/assemble.mjs
    - runtime/src/http/layer.mjs
    - runtime/src/validate/validator.mjs
    - runtime/tools/check-boundaries.mjs
key-decisions:
  - "Drain timeout is an environment setting (gateDrainMs) because the gate exists before the store opens"
  - "gateExempt passes only a maintenance hold; swap and cutover refuse every write including sign-in"
  - "HTTP metrics hooks are reused across layer rebuilds on the same metrics object"
requirements-completed: [HOT-01, HOT-02, HOT-03, OPS-01]
coverage:
  - id: D1
    description: Enable a plugin through the admin route with no restart behind the gate
    requirement: HOT-01
    verification:
      - kind: integration
        ref: test/http/hot-activation.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Maintenance mode persists and refuses writes while sign-in stays reachable
    requirement: OPS-01
    verification:
      - kind: integration
        ref: test/gate/maintenance.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Failed swaps keep the old application; compile cache and restart fallback work
    requirement: HOT-02
    verification:
      - kind: unit
        ref: test/http/swap.test.mjs
        status: pass
      - kind: integration
        ref: test/http/swap-load.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Bundle hash and load-key rules audited; builder confined by boundary check
    requirement: HOT-03
    verification:
      - kind: unit
        ref: test/loader/bundle-audit.test.mjs
        status: pass
      - kind: other
        ref: npm run check:all
        status: pass
    human_judgment: false
duration: 19min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 04: Hot activation Summary

Write gate, maintenance mode, and hot plugin activation behind a stable fetch handler: operators enable plugins without a restart while writes are refused with a clear status and the old application is kept on any failure.

## Performance

- **Duration:** ~19 min of focused execution after resume (plan wall ~19 min from mid-task)
- **Tasks:** 4/4
- **Commits:** 4

## Accomplishments

- Stable `createAppSwap` handler with hold → drain → prepare → build → warm → swap → dispose → release
- Maintenance mode persisted under `core` / `maintenance.enabled` with `system:maintenance`
- Job gating via `allowRun`, write-gate readiness details, `GATE_DRAIN_MS` / `ACTIVATION` settings
- Ajv compile cache across layers; restart notice already at 10 loads; restart activation mode
- Bundle hash audit and `createRouteLayer` / `startServer` boundary rule; `check:all` green

## Load run counts

```json
{"failedReads":0,"missing":0,"refused":0,"longestDrain":2061,"acknowledged":24,"liveHandles":0}
```

## Task Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `0df8648` | feat(http): add write gate, stable handler and hot plugin activation |
| 2 | `bcb1860` | feat(gate): add maintenance mode, job gating and write gate details |
| 3 | `5a5757c` | feat(http): harden swap, add compile cache and restart mode |
| 4 | `17ff535` | test(loader): audit bundle hash and load key rules |

## Assumptions and gaps

- **A1–A4:** Met as planned. Drain via `gateDrainMs`. Exemption narrowed for swap/cutover (A3). Plugin routes excluded by `/plugins/<name>/` prefix (A4).
- **G6 DIFFERENCE:** Bundles are written by the operator/build tool before the loader sees them; the loader verifies the hash before import and never runs a package manager (recorded in `bundle-audit.test.mjs`).

## Changes to drafted code

- Reuse HTTP metric hooks on the shared metrics object so layer rebuilds do not redefine counters
- Create settings in assemble for maintenance (not only on the loader) so no-loader tests still boot
- Export `routes` from activation and maintenance route modules for `check:routes`
- Rename the housekeeping timer so it does not collide with the maintenance service
- JSDoc on gate/swap for typecheck; biome-safe `entryFor` counter increment

## Mutations (Task 2)

| Mutation | Expected failing test | Result |
|----------|----------------------|--------|
| Admit counts exempt routes | drain waits… | Failed as expected |
| Admit after body read | refusal happens before the body… | Failed as expected |
| Skip maintenance.load at boot | maintenance mode persists… | Failed as expected |

## Mutations (Task 3)

| Mutation | Expected failing test | Result |
|----------|----------------------|--------|
| Skip warm before swap | warm-up that answers 500… | Failed as expected |
| Skip compensate | build failure keeps the old… | Failed as expected |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Metric redefined on every buildApp**
- **Found during:** Task 1
- **Issue:** `registerHttpMetrics` threw on the second layer
- **Fix:** Cache hooks on the metrics object
- **Files modified:** `src/obs/metrics.mjs`
- **Commit:** `0df8648`

**2. [Rule 3 - Blocking] Assemble loader-seam test expected registerRoutes**
- **Found during:** Task 1
- **Issue:** Hot activation uses `appRoutes` after start
- **Fix:** Updated assemble test to contribute routes via `appRoutes`
- **Files modified:** `test/kernel/assemble.test.mjs`
- **Commit:** `0df8648`

## Self-Check: PASSED

- FOUND: `runtime/src/gate/gate.mjs`, `runtime/src/http/swap.mjs`, `runtime/src/plugin-admin/activation.mjs`
- FOUND: commits `0df8648`, `bcb1860`, `5a5757c`, `17ff535` ancestors of HEAD
- `npm run check:all` exit 0 (504 tests, 482 pass, 22 skipped as pre-existing external/optional suites)

## Not run / skipped

- 22 existing skipped tests in the full suite (external services / optional paths); none newly skipped by this plan.
