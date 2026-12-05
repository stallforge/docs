---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 09
subsystem: setup-database
tags: [setup, tls, cutover-ui, boot, degraded, vendor-probe, postgres]
requires:
  - phase: 04-02
    provides: database-postgres plugin bundle and test_connection
  - phase: 04-08
    provides: cutover engine, gated store, openTarget
provides:
  - TLS and connection policy with typed acknowledgement
  - Administrator database test/migrate/status routes
  - Server-rendered setup page with strict CSP
  - Postgres boot, wiped-volume refusal, degraded recovery mode
  - Database plugin breaker exemption and call timeouts
  - Vendor probe CLI with owner waiver recorded
affects: [04-10, 04-11, 04-12]
actuals:
  tokens: 52000
  tasks: 4
  commits: 6
plan_head_before: f3b39ebd5e55a2dcf64963e77eac7c7adad68379
plan_head_after: f554a918e9860a05dd5696574bfce84d47aeb12f
tech-stack:
  added: []
  patterns:
    - TLS modes never weaken silently; unverified needs acknowledgement + boot banner + doctor warn
    - Database slot plugins skip breaker/block; default call budget 30s
    - Degraded kernel serves only health/status/recover until token recovery
    - Vendor probe env files refused inside any git tree
key-files:
  created:
    - runtime/src/database/tls-policy.mjs
    - runtime/src/database/boot-decision.mjs
    - runtime/src/database/boot-call.mjs
    - runtime/src/setup/database.routes.mjs
    - runtime/src/setup/page.mjs
    - runtime/src/kernel/degraded.mjs
    - runtime/tools/vendor-probe.mjs
    - runtime/tools/lib/probe-suite.mjs
    - runtime/docs/setup-database.md
    - runtime/docs/vendor-probe.md
  modified:
    - runtime/src/kernel/assemble.mjs
    - runtime/src/kernel/boot-checks.mjs
    - runtime/src/kernel/extension.mjs
    - runtime/src/guard/index.mjs
    - runtime/src/loader/instance.mjs
    - runtime/src/http/layer.mjs
    - runtime/src/setup/setup.routes.mjs
    - runtime/src/commands/serve.mjs
    - runtime/src/ops/doctor.mjs
    - runtime/src/config/schema.mjs
    - runtime/docs/configuration.md
key-decisions:
  - "CSP and HTML content-type come from handler headers; layer already allows content-security-policy"
  - "Postgres boot creates the provider store as the initial active store (no same-generation retarget)"
  - "Owner waived second-vendor probe under Phase 4 YOLO pre-approval; checkpoint recorded open/waived"
patterns-established:
  - "GET /setup negotiates Accept: text/html vs JSON; /admin/setup serves the page in system stage"
  - "x-instance-warnings carries database-tls-unverified when stored mode is encrypted-unverified"
requirements-completed: [SYS-06, SYS-09]
coverage:
  - id: D1
    description: Administrator can test, dry-run and migrate over real PostgreSQL with TLS policy
    requirement: SYS-06
    verification:
      - kind: integration
        ref: runtime/test/setup/database-tracer.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: Setup page serves one CSP-locked HTML document and drives the flow field names
    requirement: SYS-06
    verification:
      - kind: integration
        ref: runtime/test/setup/page.test.mjs
        status: pass
    human_judgment: true
    rationale: No browser was run; owner should walk the page at the gate
  - id: D3
    description: Boot on PostgreSQL, degraded recovery, breaker exemption
    requirement: SYS-09
    verification:
      - kind: integration
        ref: runtime/test/kernel/boot-postgres.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Vendor probe CLI against local scratch
    verification:
      - kind: integration
        ref: runtime/test/tools/vendor-probe.test.mjs
        status: pass
    human_judgment: true
    rationale: Second managed vendor not exercised; YOLO waiver recorded
duration: 180min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 09: Setup page, TLS, boot and vendor probe Summary

Administrator can move SQLite→PostgreSQL from one CSP-locked page; TLS never weakens silently; boots recover cutovers and degrade safely when Postgres is unreachable; vendor probe ships with a YOLO waiver for the second vendor.

## Performance

- **Duration:** ~180 min
- **Tasks:** 4/4
- **Commits:** 6 (measured `f3b39eb..f554a91`)

## What shipped

- TLS policy (`validateConnectionInput`, `tlsFindings`, `ACK_TEXT`) and redact keys for connection fields
- Routes: `POST /api/setup/database/test|migrate`, `GET .../status` with `system:migrate` / `system:read`
- Setup HTML page + `/admin/setup`; tracer and page-flow tests on real PG
- Config keys: `databaseConnectionPath`, `jobs`, `workerHealthPort`, `cachePollMs`
- Postgres boot path, wiped-volume refusal, degraded kernel + serve recovery loop
- Guard `exempt` for database plugins; `DATABASE_CALL_DEFAULT_MS=30000`
- Doctor check `database-tls`; header `x-instance-warnings`
- `tools/vendor-probe.mjs` with suite + dry-run cutover

## Owner action required

The vendor probe is ready. Under Phase 4 YOLO the owner pre-approved checkpoints; **second managed vendor run is waived** for this plan. Waiver text: "Phase 4 YOLO pre-approval — continue; second vendor probe left open for a later owner run." Local scratch probe: PASS (`test/tools/vendor-probe.test.mjs`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Postgres boot retarget same generation**
- **Found during:** Task 3 restart test
- **Issue:** `createActiveStore` then `retarget` with the same generation threw `store_generation_stale`
- **Fix:** Build the provider store first and pass it as the initial active store
- **Commit:** 0214349

**2. [Rule 3 - Blocking] checkBootRecord refused postgres**
- **Found during:** Task 3
- **Issue:** Pre-Task-3 check allowed only sqlite active
- **Fix:** Allow postgres active and migrating; decideBoot handles refuse/degraded
- **Commit:** 0214349

**3. [Rule 1 - Bug] Vendor probe suite reused one backend**
- **Found during:** Task 4
- **Issue:** Later cases saw missing tables / dirty state
- **Fix:** Recreate backend + declare per case; drop tables between cases
- **Commit:** bde0fcf

## Self-Check: PASSED

- SUMMARY path exists
- Commits `3a7d524`, `5343526`, `0214349`, `bde0fcf`, `5c9bc39`, `f554a91` ancestors of HEAD
- Runtime check:all green at Task 3 (711 pass); vendor-probe tests green
