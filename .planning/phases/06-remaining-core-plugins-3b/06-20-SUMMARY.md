---
phase: 06-remaining-core-plugins-3b
plan: 20
subsystem: inventory
tags: [inventory, restock, idempotency, concurrency, returns, cancellations, plugins]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: inventory 0.1.0 manifest, locations/levels/movements schema, guarded adjust batching, and announce helper
provides:
  - "@stallforge/inventory@0.1.1 manifest and package metadata with restock_refs unique-ref table and restock service"
  - "parseRestock and restock helpers in plugins/inventory/src/restock.ts with atomic batching and replay detection"
  - "handlers.restock service entrypoint in plugins/inventory/src/index.ts"
  - "9-test unit and concurrency suite in plugins/inventory/test/restock.test.ts"
  - "Return Stock With restock documentation section and movement ledger row entries in docs/plugins/inventory.md"
affects: [06-16, 06-21, orders, returns]

actuals:
  tokens: 6396
  tasks: 2
  commits: 2
  plan_head_before: 0f3c317462ec19a70a0954a503963eceb0fdbee2
  plan_head_after: 230f62153ac245e88b21b441e4efc90a81ff4333

tech-stack:
  added: []
  patterns:
    - "Idempotency keys stored in dedicated restock_refs table with unique (ref) inserted in the same sdk.data.batch as level adjust and movements insert"
    - "Batch race/conflict handler re-checks restock_refs by ref so losing concurrent callers answer { restocked: true, replayed: true } without double-counting or re-emitting stock.changed"

key-files:
  created:
    - stallforge-monorepo/plugins/inventory/src/restock.ts
    - stallforge-monorepo/plugins/inventory/test/restock.test.ts
  modified:
    - stallforge-monorepo/plugins/inventory/plugin.json
    - stallforge-monorepo/plugins/inventory/package.json
    - stallforge-monorepo/plugins/inventory/src/allocate.ts
    - stallforge-monorepo/plugins/inventory/src/index.ts
    - stallforge-monorepo/docs/plugins/inventory.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Reason allow-list is return, cancel, restock (default return) under pre-approved plan decisions"
  - "Replay calls return { restocked: true, replayed: true } without re-emitting stock.changed; unmanaged levels return { restocked: false, replayed: false, reason: 'not_managed' } without writing restock_refs"

patterns-established:
  - "Dedicated ref-ledger table pattern for idempotent plugin services added in patch releases without altering unique constraints on existing tables"

requirements-completed: []

coverage:
  - id: D1
    description: "inventory.restock adds units to a level once per ref, writes a movements row, and emits stock.changed on first execution while replaying cleanly"
    verification:
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#restock adds units to a level, writes a movement row, and emits stock.changed"
        status: pass
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#restock with the same ref replays without changing stock, movements, or events"
        status: pass
    human_judgment: false
  - id: D2
    description: "Ten concurrent same-ref calls raise stock once (1 new, 9 replayed) and ten distinct-ref calls raise stock ten times"
    verification:
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#ten concurrent calls with the same ref raise stock once and write one movement row"
        status: pass
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#ten concurrent calls with ten different refs raise stock ten times"
        status: pass
    human_judgment: false
  - id: D3
    description: "Unmanaged levels (manage_inventory: false) return not_managed without writes or consuming ref"
    verification:
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#a level with manage_inventory false returns not_managed and writes no ref, movement, or level change"
        status: pass
    human_judgment: false
  - id: D4
    description: "Missing location or level fails not_found; invalid quantity, ref, reason, or unknown key fails bad_input; default reason is return; refused calls never consume ref"
    verification:
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#unknown location or missing variant level fails with not_found and changes nothing"
        status: pass
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#bad inputs fail with bad_input and change nothing"
        status: pass
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#omitting reason defaults the movement row reason to return"
        status: pass
      - kind: unit
        ref: "plugins/inventory/test/restock.test.ts#a refused call never consumes the ref, so a later valid call with that ref succeeds"
        status: pass
    human_judgment: false
  - id: D5
    description: "Inventory docs document Return Stock With restock contract, ledger rows, and caller requirements"
    verification:
      - kind: other
        ref: "npm run docs:check && npm run docs:build"
        status: pass
    human_judgment: false

duration: 37min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 20: Inventory Restock Service Summary

**Shipped `@stallforge/inventory@0.1.1` with the idempotent `restock` service, unique-ref `restock_refs` ledger table, 9-test unit/concurrency suite, and updated plugin documentation.**

## Performance

- **Duration:** ~37 min (11:58:38Z to 12:35Z including local CI, PostgreSQL 18 conformance retry, and hosted CI inspection)
- **Completed:** 2026-12-07
- **Tasks:** 2 of 2
- **Files modified:** 8

## Accomplishments

- Bumped `@stallforge/inventory` (`plugin.json`, `package.json`, `package-lock.json`) to `0.1.1`, exposed the `restock` service, and added the `restock_refs` table (`ref` unique, `variant_id`, `location_id`, `quantity`).
- Exported `errorCode` and `isRace` from `plugins/inventory/src/allocate.ts` and created `plugins/inventory/src/restock.ts` (`parseRestock`, `restock`) to validate inputs (`quantity` integer `1..1_000_000_000`, `reason` in `['return', 'cancel', 'restock']` defaulting to `'return'`, trimmed non-empty strings up to 200 chars, strict field allow-list), check `restock_refs`, verify location/level existence (`not_found`), honor `manage_inventory: false` (`{ restocked: false, replayed: false, reason: 'not_managed' }`), atomically insert into `restock_refs` + adjust `levels.available` + insert into `movements`, convert concurrent unique-key `conflict`/race losses with a seen `ref` into `{ restocked: true, replayed: true }`, and call `announce(sdk, [request.variant_id])` on first write only.
- Wired `handlers.restock` in `plugins/inventory/src/index.ts` and wrote `plugins/inventory/test/restock.test.ts` (2 tracer tests + 7 concurrency, unmanaged, refusal, default-reason, and non-consuming refusal tests).
- Documented `Return Stock With restock` and updated movement reasons and exposed services in `docs/plugins/inventory.md`.

## Task Commits

Each task was committed atomically on `active-dev` with DCO sign-off and verified SSH signatures, then pushed to `origin/active-dev`:

1. **Task 1 (tracer): restock returns units to a level once, end to end through the service** - `5dc13d8` (`feat(inventory): add idempotent restock service and ref ledger`)
2. **Task 2: Concurrency, refusals and docs for restock** - `230f621` (`test(inventory): add restock concurrency, refusal tests, and docs`)

## Files Created/Modified

- `stallforge-monorepo/plugins/inventory/src/restock.ts` - `parseRestock` validator and idempotent `restock` batch executor
- `stallforge-monorepo/plugins/inventory/test/restock.test.ts` - 9 tests covering first restock, replay, 10-way concurrent same/distinct refs, unmanaged, `not_found`, `bad_input`, default reason, and non-consuming refusals
- `stallforge-monorepo/plugins/inventory/plugin.json` - Version `0.1.1`, `restock_refs` table, and `restock` service
- `stallforge-monorepo/plugins/inventory/package.json` - Version `0.1.1`
- `stallforge-monorepo/plugins/inventory/src/allocate.ts` - Exported `errorCode` and `isRace`
- `stallforge-monorepo/plugins/inventory/src/index.ts` - Imported `parseRestock`/`restock` and registered `handlers.restock`
- `stallforge-monorepo/docs/plugins/inventory.md` - Added `Return Stock With restock` section, service entry, and movement reason entries
- `stallforge-monorepo/package-lock.json` - Updated `@stallforge/inventory` workspace version string via `npm install --package-lock-only --offline`

## Verification Results

| Check | Outcome | Notes |
| --- | --- | --- |
| `node --test plugins/inventory/test/restock.test.ts` | Pass | 9/9 pass (first restock, replay, 10-way same-ref race, 10-way distinct refs, `not_managed`, `not_found`, `bad_input`, default reason, non-consuming refusals) |
| `npm run test -w @stallforge/inventory` | Pass | 42/42 pass across 5 suites |
| `npm run test -w @stallforge/orders` | Pass | 221/221 pass across 36 suites |
| `npm run test:contract` | Pass | 55/55 slot/contract suite tests pass |
| `npm run test:route-policy` | Pass | 132 routes checked; 13/13 route tests pass |
| `npm run test:import-boundary` | Pass | Boundary, dependency, and plugin import checks pass |
| `npm run test:conformance-sqlite` | Pass | 4/4 pass |
| `npm run slot-coverage:check` | Pass | 6 alpha slots, 14 other slots pass |
| `npm run lint` / `typecheck` / `plan-ids:check` / `brand:check` | Pass | Biome lint (1,131 files, 0 warnings), workspace typecheck, plan-ids, and brand checks exit 0 |
| `npm run docs:check` / `docs:build` / `build --workspaces --if-present` | Pass | Docs validation passed; VitePress built in 2.38s; `@stallforge/database-postgres` built |
| Manifest & docs acceptance greps | Pass | `"name": "restock"` = 1, `restock_refs` = 1, `"version": "0.1.1"` = 1, `Return Stock With restock` = 1 |
| `npm run ci:local` + `act -j conformance-pg18` retry | Partial -> Pass | `ci:local` passed 12/13 stages (`actionlint`, `zizmor`, `biome`, `sweep:preflight`, `act:lint`, `act:typecheck`, `act:unit` Node 26 & 24, `act:contract`, `act:route-policy`, `act:import-boundary`, `act:conformance-sqlite`, `sweep:leak-check`); `act:conformance-pg18` failed on transient `npm ci --ignore-scripts` `ETIMEDOUT`, then exited 0 on immediate `act pull_request -W .github/workflows/ci.yml -j conformance-pg18` retry (47/47 PG18 tests + 3/6 runtime tests with 3 skipped for unset PG env) |
| Hosted CI run `47816350070` (`230f621`) | Partial fail (pre-existing) | 15 jobs passed (`plan`, `lint`, `typecheck`, `unit` x2, `contract`, `route-policy`, `import-boundary`, `conformance-sqlite`, `conformance-pg18`, `image`, `scope-two-tenant`, `outbox-soak`, `crash-matrix`, `n1`); `postgres-worker` and `postgres` shards failed/timed out on pre-existing `database-postgres` `image-plugins.json` pin mismatch (also seen on parent commits `e341919` and `3424e10`) |
| `npm run freeze:check` | Fail (pre-existing) | Failed `plugin-pin` on pre-existing `database-postgres` bundle hash mismatch (`10fbe78050a5` vs `2b92459bdc62`); `tests-runtime` and `runtime-checks` `NOT_RUN` due to PG env unset on bare host |
| `npx trail build` | Pass | Rebuilt monorepo graph cleanly (5,315 nodes, 15,814 edges, 875 files) |

## Threat Mitigations Verified (`T-06-260` to `T-06-262`, `T-06-SC`)

- **T-06-260 (double stock):** `restock_refs` unique `(ref)` is inserted in the same `sdk.data.batch` as `levels` adjust and `movements` insert; losing concurrent calls fall into `isRace`/`conflict`, re-check `restock_refs`, and return `{ restocked: true, replayed: true }`. Verified by the 10-way same-ref test in `plugins/inventory/test/restock.test.ts`.
- **T-06-261 (inflation bounds & caller gate):** Callers require declared dependency `inventory` and `plugins:call`; `parseRestock` caps `quantity` at `1_000_000_000`, restricts `reason` to `['return', 'cancel', 'restock']`, and rejects unknown fields with `bad_input`.
- **T-06-262 (repudiation):** Every first call records both a `restock_refs` row with `quantity` and a `movements` row with positive `delta`, `reason`, and `ref`.
- **T-06-SC (supply chain):** Zero new dependencies added; `package-lock.json` diff touches only `@stallforge/inventory` version `0.1.0` -> `0.1.1`.

## Decisions Made

None - implemented per the plan specification and accepted plan-level decisions (`return`/`cancel`/`restock` allow-list, no `stock.changed` on replay, patch bump `0.1.1`).

## Deviations from Plan

1. **Task 2 TDD sequence:** Task 1 (`type="tracer"`) already required writing the full `parseRestock` / `restock` implementation (`plugins/inventory/src/restock.ts`) so the tracer worked end-to-end; as a result, the 7 concurrency, unmanaged, refusal, and default-reason tests added in Task 2 passed on their first run against Task 1's module rather than going RED first.
2. **`handlers.restock` return object construction:** Instead of casting `(await restockStock(...)) as unknown as Plain`, `plugins/inventory/src/index.ts` constructs the plain return object explicitly (`{ restocked, replayed, ...(reason === undefined ? {} : { reason }) }`) so `reason` is omitted when `undefined` and no cast is needed.

**Total deviations:** 2 minor implementation/process adjustments; no scope creep.

## Issues Encountered

- Local `npm run ci:local` hit a transient `ETIMEDOUT` during `npm ci --ignore-scripts` inside `act:conformance-pg18`; re-running `act pull_request -W .github/workflows/ci.yml -j conformance-pg18` passed cleanly.
- Hosted CI (`47816350070`) and `npm run freeze:check` hit a pre-existing `database-postgres` `image-plugins.json` pin mismatch (`10fbe78050a5` vs `2b92459bdc62`, reproducible on parent commits `3424e10` and `e341919`). Logged in `.planning/phases/06-remaining-core-plugins-3b/deferred-items.md` and left untouched to keep `06-20` strictly within `files_modified`.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `@stallforge/inventory@0.1.1` exposes `restock` with `^0.1.0` compatibility for `06-16` (customer returns plugin) and `06-21` (orders `0.2.0` cancel with restock).
- Pre-existing `database-postgres` `image-plugins.json` pin mismatch should be refreshed separately so hosted `postgres` and `postgres-worker` CI jobs return to green.

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-07*

## Self-Check: PASSED

- Verified all 8 created/modified files exist in `stallforge-monorepo` and working tree is clean (`git status --short` empty).
- Verified commits `5dc13d8` and `230f621` are SSH-signed, DCO-signed, ancestors of `HEAD` (`230f62153ac245e88b21b441e4efc90a81ff4333`) on `active-dev`, and pushed to `origin/active-dev`.
