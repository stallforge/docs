---
phase: 06-remaining-core-plugins-3b
plan: 14
subsystem: plugins
tags: [inventory, allocation-strategy, slots, stock-holds]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: inventory allocate/reserveHold, allocation-strategy slot shape and reference plugin
provides:
  - Inventory calls the exclusive allocation-strategy slot during reserve
  - Built-in priority default matching the slot contract and reference plugin
  - Fail-closed validation of strategy answers with unavailable reasons
affects: [strategy plugins, checkout holds, inventory operators]

actuals:
  tokens: 9409
  tasks: 3
  commits: 3

plan_head_before: 94d18e6dc4f8f4384f9e99381b48b680c2606fac
plan_head_after: 6874d96d76143261aa28bf607cabe7c90e992e2a

tech-stack:
  added: []
  patterns:
    - Detect unclaimed exclusive slots via not_found message prefix
    - Strategy proposes; guarded adjust decides under concurrency
    - Inventory never claims allocation-strategy (required plugin replacement rule)

key-files:
  created:
    - stallforge-monorepo/plugins/inventory/src/strategy.ts
    - stallforge-monorepo/plugins/inventory/test/strategy.test.ts
    - stallforge-monorepo/plugins/inventory/test/strategy-slot.test.ts
    - stallforge-monorepo/plugins/inventory/test/sdk-testkit.d.ts
    - stallforge-monorepo/docs/slots/allocation-strategy.md
  modified:
    - stallforge-monorepo/plugins/inventory/src/allocate.ts
    - stallforge-monorepo/plugins/inventory/plugin.json
    - stallforge-monorepo/plugins/inventory/package.json
    - stallforge-monorepo/docs/plugins/inventory.md
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Default strategy lives inside inventory; inventory does not claim the slot"
  - "No provider detected from host not_found message starting with no plugin claims slot"
  - "Bad or failing strategies fail the hold closed with unavailable reasons"
  - "Inventory 0.1.3 gains slots:call; operators re-approve capabilities on upgrade"

patterns-established:
  - "Optional Chosen map on planHold preserves three-argument callers"
  - "makePluginDir spy plugins record slot inputs beside inventory in the testkit"

requirements-completed: [INV-03]

coverage:
  - id: D1
    description: A loaded strategy plugin chooses the location a hold reserves from
    requirement: INV-03
    verification:
      - kind: unit
        ref: plugins/inventory/test/strategy-slot.test.ts#a strategy plugin that prefers the highest priority reserves from overflow
        status: pass
    human_judgment: false
  - id: D2
    description: Built-in default passes slot shape cases and matches the reference strategy
    requirement: INV-03
    verification:
      - kind: unit
        ref: plugins/inventory/test/strategy.test.ts#allocateByPriority against the slot shape cases
        status: pass
      - kind: unit
        ref: plugins/inventory/test/strategy.test.ts#six scenarios with distinct priorities give identical output
        status: pass
    human_judgment: false
  - id: D3
    description: Misbehaving strategies fail closed without changing stock; races stay single-winner
    requirement: INV-03
    verification:
      - kind: unit
        ref: plugins/inventory/test/strategy-slot.test.ts#a ghost strategy fails the hold and changes nothing
        status: pass
      - kind: unit
        ref: plugins/inventory/test/strategy-slot.test.ts#two reserve calls racing with a strategy leave exactly one winner
        status: pass
    human_judgment: false
  - id: D4
    description: Allocation-strategy slot documentation linked from the docs index
    requirement: INV-03
    verification:
      - kind: other
        ref: npm run docs:check
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-08
status: complete
---

# Phase 06 Plan 14: Allocation-strategy slot Summary

**Inventory holds call the exclusive allocation-strategy slot, keep today's priority default when nobody claims it, and fail closed on bad strategy answers.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-12-08T01:46:17Z
- **Completed:** 2026-12-08T01:52:55Z
- **Tasks:** 3
- **Files modified:** 11

## Accomplishments
- Wired `chooseLocations` into every `reserveHold` attempt so a strategy plugin picks the location
- Shipped `allocateByPriority` that matches the slot shape cases and the SDK reference plugin
- Fail-closed refusals for invalid or throwing strategies, plus slot docs linked from the index

## Task Commits

Each task was committed atomically:

1. **Task 1: Strategy plugin decides hold location end to end** - `bc0bdb4` (feat)
2. **Task 2: Built-in default passes slot contract and matches reference** - `a9715ea` (test)
3. **Task 3: Misbehaving strategies fail closed and slot is documented** - `6874d96` (feat)

**Plan metadata:** pending (commit_docs false; planning SUMMARY lives outside monorepo)

## Files Created/Modified
- `plugins/inventory/src/strategy.ts` - Default strategy, input builder, output checker, slot call
- `plugins/inventory/src/allocate.ts` - Optional Chosen on planHold; reserveHold asks the slot
- `plugins/inventory/test/strategy-slot.test.ts` - End-to-end provider, failure, race coverage
- `plugins/inventory/test/strategy.test.ts` - Contract cases, equivalence, readChoices, buildInput
- `docs/slots/allocation-strategy.md` - Slot behavior, failure modes, provider guide
- `docs/plugins/inventory.md` / `docs/index.md` - Strategy section and index link
- `plugins/inventory/plugin.json` / `package.json` / `package-lock.json` - 0.1.3 and `slots:call`

## Decisions Made
- Followed owner-accepted decisions: default inside inventory, detect unclaimed via error text, fail closed, variant id as sku, location name as location_id, patch bump with `slots:call`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed inventory-stays-active assertion**
- **Found during:** Task 1
- **Issue:** Reloading inventory after the strategy plugin returned `refused`
- **Fix:** Assert via host `state('inventory')` instead of a second `load`
- **Files modified:** `plugins/inventory/test/strategy-slot.test.ts`
- **Verification:** Tracer suite green
- **Committed in:** `bc0bdb4`

**2. [Rule 1 - Bug] Aligned buildInput expectation with available-map prose**
- **Found during:** Task 2
- **Issue:** Draft expected `{ v1: 0 }` but prose includes all levels at the location
- **Fix:** Expect `{ v1: 0, v2: 5 }` for the inactive/unmanaged fixture
- **Files modified:** `plugins/inventory/test/strategy.test.ts`
- **Verification:** strategy.test.ts green
- **Committed in:** `a9715ea`

**3. [Rule 3 - Blocking] Added `#sdk/testkit` ambient types and GET query for snapshots**
- **Found during:** Task 1 / Task 3
- **Issue:** Typecheck lacked `#sdk/testkit` declarations; GET `/levels` and `/movements` require `variant_id`
- **Fix:** Local `sdk-testkit.d.ts`; `rows()` passes `variant_id`
- **Files modified:** `plugins/inventory/test/sdk-testkit.d.ts`, `strategy-slot.test.ts`
- **Verification:** typecheck and failure tests green
- **Committed in:** `bc0bdb4`, `6874d96`

---

**Total deviations:** 3 auto-fixed (2 bug, 1 blocking)
**Impact on plan:** Required for correctness and typecheck; no scope creep.

## Issues Encountered
- Pre-commit Biome rejected a non-null assertion in the tracer test; replaced with `assert.ok`.
- Owner cancelled mid close-out; SUMMARY was parked then restored after verification.
- First full `ci:local` after restore failed `act:route-policy` on `npm ci` ETIMEDOUT; retry of that job and local `npm run test:route-policy` both passed. Inventory package tests 76/76 and `docs:check` passed. Earlier full suite (after 06-13) had already been 13/13.

## User Setup Required
None - no external service configuration required. Operators re-approve inventory capabilities on upgrade because of `slots:call`.

## Next Phase Readiness
- INV-03 delivered; Phase 6 plan execution is 23/23.
- Ready for phase verification.

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-08*
