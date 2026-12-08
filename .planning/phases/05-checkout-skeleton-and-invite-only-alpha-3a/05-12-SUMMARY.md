---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 12
subsystem: orders
tags: [states, host-area, sdk, transitions, manifest]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: plugin composition seam, cart/checkout skeleton, manifest states key validation
provides:
  - Read-only host states area unioning active plugin declarations
  - SDK states.list and states.check with null capability
  - Orders docs section on declaring states
affects: [orders plugin transition log, checkout finalize]

actuals:
  tokens: 8576
  tasks: 1
  commits: 4

plan_head_before: f2218dff788339632f4f9ded1e66c4e44a8acd8c
plan_head_after: f941e866933a9feec3e4f82c97ab99b42b8465f4

tech-stack:
  added: []
  patterns:
    - METHODS entry null means no capability (facade, host, fake host, scanner)
    - createStatesArea({ bridge }) reads list/isActive/manifestOf

key-files:
  created:
    - packages/contracts/rfc/0005-order-states.md
    - packages/runtime/src/host/states.mjs
    - packages/runtime/test/host/states.test.mjs
    - packages/plugin-sdk/test/states.test.mjs
    - .changeset/order-states-host-area.md
    - docs/plugins/orders.md
  modified:
    - packages/runtime/src/host/index.mjs
    - packages/runtime/src/kernel/loader-adapter.mjs
    - packages/plugin-sdk/src/facade.mjs
    - packages/plugin-sdk/src/host-fake.mjs
    - packages/plugin-sdk/src/scan.mjs
    - packages/plugin-sdk/src/surface.mjs
    - packages/plugin-sdk/types/sdk.d.ts
    - packages/contracts/public-surface.json
    - packages/runtime/test/host/kernel-host.test.mjs
    - docs/start-here.md

key-decisions:
  - "states.list and states.check map to null capability; no states:read in the manifest enum"
  - "Union is over active plugins only via bridge.list + isActive + manifestOf"

patterns-established:
  - "Null METHODS capability skips facade, host, fake-host and scanner capability gates"
  - "loader bridge exposes list() for host areas that need every attached plugin"

requirements-completed: [ORD-02]

coverage:
  - id: D1
    description: Host unions add states and transition pairs from active manifests
    requirement: ORD-02
    verification:
      - kind: unit
        ref: packages/runtime/test/host/states.test.mjs#list returns the sorted union of add states and transition pairs from active manifests
        status: pass
      - kind: unit
        ref: packages/plugin-sdk/test/states.test.mjs#list and check answer from loaded manifests with no capability declared
        status: pass
    human_judgment: false
  - id: D2
    description: check allows declared pairs and refuses with conflict plus allowed-from list
    requirement: ORD-02
    verification:
      - kind: unit
        ref: packages/runtime/test/host/states.test.mjs#check allows a declared pair whose endpoints are in the union, and refuses otherwise
        status: pass
    human_judgment: false
  - id: D3
    description: Inactive plugins contribute nothing; unknown dimension is bad_input; no write path
    requirement: ORD-02
    verification:
      - kind: unit
        ref: packages/runtime/test/host/states.test.mjs#an inactive plugin contributes no states or transitions
        status: pass
      - kind: unit
        ref: packages/plugin-sdk/test/states.test.mjs#an unloaded plugin contributes nothing to list or check
        status: pass
    human_judgment: false

duration: 7min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 12: Order States Host Area Summary

**Read-only `sdk.states.list` / `sdk.states.check` union active plugin manifest declarations so any plugin can validate transitions without a new capability.**

## Performance

- **Duration:** 7 min
- **Started:** 2026-12-06T00:52:49Z
- **Completed:** 2026-12-06T00:59:35Z
- **Tasks:** 1
- **Files modified:** 16

## Accomplishments

- RFC documents the host states area and the null-capability choice.
- Runtime `createStatesArea` plus SDK facade, fake host, scanner and surface expose `states.list` and `states.check`.
- Orders docs page explains how plugins declare states and how the SDK answers.

## Task Commits

1. **Task 1: Host states area and SDK method** — delivered across:
   - `8e1a9ae` docs(contracts): add the order states host area proposal
   - `95595c5` feat(runtime): add the states host area and sdk method
   - `fc588b9` chore(contracts): sync states methods onto the public surface
   - `f941e86` docs: add the orders plugin page

## TDD Gate Compliance

Plan type is `execute` with per-task `tdd="true"`. Behavior tests were written and run green with implementation in the feat commit (runtime change and its tests in the same commit). Formal RED evidence classifier was not required (`tdd_mode` false from init).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Null-capability wiring across facade, host, fake host and scanner**
- **Found during:** Task 1
- **Issue:** Every METHODS entry previously required a capability string; the plan forbids adding a states capability.
- **Fix:** Map `states.list` / `states.check` to `null` and skip the capability gate when `needed === null` (same approach drafted for inbound). Updated scanner unused/undeclared capability logic and METHODS surface type to `Capability | null`.
- **Files modified:** `packages/plugin-sdk/src/facade.mjs`, `packages/plugin-sdk/src/host-fake.mjs`, `packages/plugin-sdk/src/scan.mjs`, `packages/plugin-sdk/src/surface.mjs`, `packages/runtime/src/host/index.mjs`
- **Commit:** `95595c5`

**2. [Rule 3 - Blocking] Bridge needed `list()` for active-plugin enumeration**
- **Found during:** Task 1
- **Issue:** `createStatesArea({ bridge })` must walk every attached plugin; the loader bridge only exposed `manifestOf` / `isActive` / `claimants`.
- **Fix:** Added `list: () => core.list().map((plugin) => plugin.name)` on the kernel loader bridge.
- **Files modified:** `packages/runtime/src/kernel/loader-adapter.mjs`
- **Commit:** `95595c5`

**3. [Rule 1 - Bug] Kernel host bare-plugin capability test assumed every method is denied**
- **Found during:** Task 1 verification
- **Issue:** Open (null-capability) methods succeed without audit denials, so `denied.length >= METHODS.length` failed.
- **Fix:** Assert gated methods are denied; open methods are not; audit count is at least the gated count.
- **Files modified:** `packages/runtime/test/host/kernel-host.test.mjs`
- **Commit:** `95595c5`

**4. [Rule 3 - Blocking] Public surface sync uses the plugin-sdk surface:write script**
- **Found during:** Task 1
- **Issue:** Plan named `npm run surface:write -w @stallforge/contracts`, which only refreshes contract-file hashes; SDK method entries come from `@stallforge/plugin-sdk` surface sync.
- **Fix:** Ran `npm run surface:write -w @stallforge/plugin-sdk` and committed `public-surface.json`.
- **Files modified:** `packages/contracts/public-surface.json`
- **Commit:** `fc588b9`

## Threat Flags

None — states area is read-only names from active manifests; mitigations for T-5-67 are covered by tests (inactive plugin, unknown dimension, no write path, no capability).

## Known Stubs

None.

## Verification

- `node --test packages/runtime/test/host/states.test.mjs packages/plugin-sdk/test/states.test.mjs` — pass (8)
- `npm run surface:check -w @stallforge/contracts` — pass
- `npm run surface:check -w @stallforge/plugin-sdk` — pass
- `npm run test:contract` — pass
- `npm run lint` — pass
- `npm run typecheck` — pass
- `npm test` — pass
- `npm run plan-ids:check` — pass
- `npm run brand:check` — pass
- Hosted CI — NOT RUN

## Self-Check: PASSED

- FOUND: `packages/runtime/src/host/states.mjs`
- FOUND: `packages/plugin-sdk/test/states.test.mjs`
- FOUND: `docs/plugins/orders.md`
- FOUND: commits `8e1a9ae`, `95595c5`, `fc588b9`, `f941e86` ancestors of HEAD
