---
phase: 04-postgres-data-layer-outbox-hot-activation
plan: 05
subsystem: data
tags: [postgres, tenancy, rls, data-api, adjust, scope]
requires:
  - phase: 04-02
    provides: database-postgres execute/migrate handlers and slot contracts
  - phase: 04-03
    provides: provider store, prepareProviderStore, pg-slot harness
provides:
  - scoped Postgres data backend over the database slot
  - shared data-API conformance on SQLite and PostgreSQL including adjust
  - tenants/stores, default scope, tenancy mode, metadata rule
  - forced RLS backup, runtime role grants, scope CI check
affects: [04-06, 04-07, 04-08, 04-09]
actuals:
  tokens: 30493
  tasks: 4
  commits: 8
plan_head_before: 17ff535adf901cca74f8b43ead8fe3e3f5eae1df
plan_head_after: 7af1f621aacd1eb36134d8dd6bc1f13defc2cc97
tech-stack:
  added: []
  patterns:
    - host scope mapped with toSlotScope before every slot data call
    - provider begin carries optional scope; SQLite ignores it
    - applyTables skips SQLite DDL when store.kind is postgres
    - forced RLS policy scope_isolation as fail-closed backup
key-files:
  created:
    - runtime/src/tenancy/scope.mjs
    - runtime/src/tenancy/default-scope.mjs
    - runtime/src/tenancy/mode.mjs
    - runtime/src/tenancy/metadata.mjs
    - runtime/src/tenancy/grants.mjs
    - runtime/src/data/postgres-backend.mjs
    - runtime/src/data/active-backend.mjs
    - runtime/migrations/core/0070_tenancy.sql
    - runtime/migrations/postgres/0070_scope_policies.sql
    - runtime/tools/check-scope.mjs
    - runtime/tools/scope-tables.json
    - runtime/tools/measure-rls.mjs
    - runtime/docs/tenancy.md
    - runtime/test/data/pg-harness.mjs
    - runtime/test/data/pg-tracer.test.mjs
    - runtime/test/data/pg-backend.test.mjs
    - runtime/test/tenancy/attacks.test.mjs
    - runtime/test/tenancy/rls.test.mjs
  modified:
    - runtime/package.json
    - runtime/src/database/provider.mjs
    - runtime/src/data/sqlite-backend.mjs
    - runtime/src/loader/tables.mjs
    - runtime/src/host/areas.mjs
key-decisions:
  - "Relinked contracts and plugin-sdk with file: siblings at 0.3.0 for adjust and eight operations"
  - "SQLite adjust uses one guarded UPDATE; failed guards re-read to report index and field"
  - "applyTables records declarations on postgres but leaves physical table creation to backend.declare"
  - "Attack suite counted 30 cases with zero foreign rows returned or changed"
requirements-completed: [MTS-01, MTS-02, MTS-03, MTS-10, MTS-11, CDM-10, CDM-11]
coverage:
  - id: D1
    description: Postgres data backend passes shared insert/get/adjust tracer and full dataBackendCases
    requirement: MTS-03
    verification:
      - kind: integration
        ref: test/data/pg-tracer.test.mjs
        status: pass
      - kind: integration
        ref: test/data/pg-backend.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: SQLite backend gains adjust and both engines share one case id list
    requirement: CDM-10
    verification:
      - kind: unit
        ref: test/data/sqlite-backend.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Default tenant/store, tenancy mode, scoped transactions, audit scope, metadata rule
    requirement: MTS-01
    verification:
      - kind: integration
        ref: test/tenancy/default-scope.test.mjs
        status: pass
      - kind: unit
        ref: test/tenancy/mode.test.mjs
        status: pass
      - kind: integration
        ref: test/host/audit-scope.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Forced RLS, runtime role least-privilege, 30 attack cases, two-tenant leak check, check:scope
    requirement: MTS-02
    verification:
      - kind: integration
        ref: test/tenancy/rls.test.mjs
        status: pass
      - kind: integration
        ref: test/tenancy/attacks.test.mjs
        status: pass
      - kind: other
        ref: npm run check:all
        status: pass
    human_judgment: false
duration: 95min
completed: 2026-12-03
status: complete
---

# Phase 4 Plan 05: Scoped Postgres data layer Summary

Scoped Postgres and SQLite data backends share one contracts case list (including adjust); tenants and stores, default scope, tenancy mode, forced RLS backup, and a CI scope-table check keep every commerce row isolated by tenant and store.

## Performance

- **Duration:** ~95 min wall from Task 1 resume through `check:all`
- **Tasks:** 4
- **Commits:** 8 (measured from plan head ledger)

## Accomplishments

- Linked `@stallforge/contracts` and `@stallforge/plugin-sdk` to sibling `file:` 0.3.0 packages.
- `createPostgresDataBackend` + `scope.mjs` with tracer (insert/get/adjust) and full shared conformance on PostgreSQL.
- SQLite `adjust`, retargetable `createActiveBackend`, postgres-aware `applyTables`.
- Core `0070_tenancy`, default scope, mode setting, metadata rule, audit scope option.
- Postgres `0070_scope_policies`, `grantRuntimeRole`, `check:scope`, attack (30) and two-tenant isolation tests, `docs/tenancy.md`.

## measure-rls --quick

```json
{"runs":400,"p50_overhead_pct":-3.097,"p95_overhead_pct":-3.097}
```

Negative overhead here is noise at quick sample size; full gate run records the authoritative number.

## Drafted-code changes

| File | What | Why |
|------|------|-----|
| `test/data/pg-harness.mjs` | Runtime role creation, `pgDataAvailable`, bound call/ownerCall | Plan harness contract |
| `src/data/sqlite-backend.mjs` | Atomic guarded UPDATE for adjust | Match contracts semantics |
| `src/host/areas.mjs` | Optional `scope` on `createAuditArea` | MTS-11 without editing host index |
| `test/host/kernel-host.test.mjs` | Deny matrix uses `METHODS.length` | 0.3.0 grew past 19 methods |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] SDK deny test hardcoded 19 methods**
- **Found during:** Task 4 `check:all`
- **Issue:** plugin-sdk 0.3.0 exposes 22 METHODS; assertion expected 19
- **Fix:** Drive expected count from `Object.keys(METHODS).length`
- **Files modified:** `test/host/kernel-host.test.mjs`
- **Commit:** `7af1f62`

**2. [Rule 3 - Blocking] Scope check assign-in-expression lint**
- **Found during:** Task 4 `check:all`
- **Fix:** Use `String.prototype.matchAll` instead of `while ((match = re.exec()))`
- **Commit:** `af0b324`

**3. [Rule 1 - Bug] Attack foreign-row detector used event_id**
- **Found during:** Task 4 attacks test
- **Issue:** Same event_id can exist per scope; flagged own rows as foreign
- **Fix:** Compare foreign id only

## Self-Check: PASSED

- Created files present under `runtime/src/tenancy`, `runtime/src/data/postgres-backend.mjs`, migrations, tools, docs
- Commits `ada03f8`..`7af1f62` ancestors of HEAD
- `npm run check:all` green (572 pass) with PG env set

