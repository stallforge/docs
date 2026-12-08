---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 34
subsystem: orders, runtime tests
tags: [checkout, reconciliation, races, webhooks, crash-recovery, postgres]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: start/complete checkout halves, automatic payment undo, provider events consumed once (05-33)
provides:
  - orders job `reconcile-checkouts` (every 60 s) and service `reconcile_checkouts` with setting `reconcile_after_seconds` (default 120)
  - test-only plugins `controllable-payment` (gate, outcome, void support, status block, signed webhook) and `race-probe`
  - three PostgreSQL race tests (webhook before return, hold expiry during authorization, SIGKILL after authorization)
  - `test:races` scripts (runtime and root); runtime `test:e2e` runs the races after the e2e files
  - two concurrency fixes in orders found by the race tests (order.placed once; concurrent undo)
  - finished `docs/checkout-races.md`
affects: [real payment provider plugin, checkout docs]

actuals:
  tasks: 3
  commits: 6
  tests_orders_package: 212 pass, 0 fail

plan_head_before: 49b42e0
plan_head_after: 3ad8810
---

# Plan 34: Reconciliation and Checkout Race Proofs Summary

Unfinished paid checkouts are now reconciled by a job, and three checkout races are proven on PostgreSQL. Each ends in exactly one order or an undone payment, never both. The race tests found two real concurrency bugs in orders, and both are fixed.

## Task Commits

1. **Task 1: reconciliation job.** `1b89452` (feat(orders): reconcile paid checkouts with no order)
2. **Task 2: controllable provider, signature cases, webhook-before-return and hold-expiry races**
   - `3705c4b` (fix(orders): announce a placed order once when two callers finish it). This is a deviation found by race 1.
   - `7dea7a0` (test(runtime): prove webhook-before-return and hold expiry races on pg)
3. **Task 3: kill test, scripts, docs**
   - `2298350` (fix(orders): let two callers undo the same payment at once). This is a deviation found by race 3.
   - `9a74f68` (test(runtime): prove a killed process recovers on postgres)
   - `3ad8810` (docs: finish the checkout resilience page)

Pushed: `git push origin active-dev` succeeded (`49b42e0..3ad8810`).

## Files Created/Modified

- **Orders plugin:**
  - `plugins/orders/src/reconcile.ts` (new) and `plugins/orders/src/index.ts`, which adds the job handler, the service handler and re-exports.
  - `plugins/orders/plugin.json`, which adds the setting, the job and the service.
  - `plugins/orders/src/attempt.ts`, where `emitted` is claimed before `order.placed`.
  - `plugins/orders/src/undo.ts`, where `settle` re-reads on a lost update.
- **Orders tests:** `plugins/orders/test/reconcile.test.ts` (new, 23 tests), `plugins/orders/test/support/fake-ports.ts` (new), `plugins/orders/test/support/stub-ctx.ts`, `plugins/orders/test/attempt.test.ts` (+2 tests), `plugins/orders/test/undo.test.ts` (+2 tests).
- **Runtime test fixtures:**
  - `packages/runtime/test/fixtures/controllable-payment/{plugin.json,src/index.ts}` (new)
  - `packages/runtime/test/fixtures/race-probe/{plugin.json,src/index.ts}` (new)
- **Runtime race tests** (all new, in `packages/runtime/test/races/`): `helpers.mjs`, `webhook-before-return.test.mjs`, `hold-expires-during-authorization.test.mjs`, `killed-after-authorization.test.mjs` and `kill-child.mjs`.
- **Scripts:**
  - `packages/runtime/package.json` adds `test:races` and makes `test:e2e` run `test:races` after the e2e files.
  - The root `package.json` adds `test:races`.
- **Docs:** `docs/checkout-races.md`, which now covers reconciliation, the three races, the webhook signature and replay rules, and how to run the race tests.

## Decisions Made

**Reconciliation**
- The service `reconcile_checkouts` accepts an optional `now` (ISO). Tests use it to move past the quiet time; the job always uses the wall clock.
- An abandoned `session_open` attempt is moved to `abandoned` with a version-guarded update, and only then is its stock released.
- A failed attempt is audited as `orders.reconcile_failed`, which the host stores as `plugin.orders.reconcile_failed`, together with its error code. The run then continues with the other attempts.

**Controllable payment fixture**
- The fixture keeps every wait under 3.5 s, because the host's plugin call timeout is 5 s and cannot be changed in `bootCommerce`.
- `authorize` never overwrites a status the webhook already set, so race 1 matches a real provider.
- The fixture's `getStatus` block applies to every caller while it is set. In the child process, the provider's `payment.status_changed` event also reaches `getStatus`, through the outbox relay and the orders subscriber. If the block applied only to the first call, the event path would place the order before the kill and close the window the test needs.

**Kill test**
- In the stock-taken variant, the test sweeps the hold and has another cart take the unit before it lifts the block after the restart. Without that ordering, a redelivered provider event could place the order before the sweep, and the test would be flaky.

**Undo concurrency rule**
- When two callers undo the same payment, a final result (`succeeded` or `not_supported`) that one of them already wrote stands, and a `pending` or `failed` row is overwritten. `payment.undo_failed` is announced only when `failed` is the result that stands.

## Deviations from Plan

1. **[Rule 1, bug] `order.placed` was emitted twice when two callers finished the same attempt.**
   - Race 1 on PostgreSQL found two `order.placed` outbox rows for one order. Both the webhook path and the browser path read `emitted=false` and emitted before either one set the flag.
   - Fix: `finalize` claims `emitted` with a versioned update before it emits, and clears the claim if the emit throws.
   - Trade-off: a SIGKILL exactly between the claim and the outbox append would lose the event. Before the fix, every concurrent finish duplicated it.
   - Tests: two in `attempt.test.ts`, one for concurrent finishers and one for a failed emit that is not marked as sent.
   - Commit: `3705c4b`.
2. **[Rule 1, bug] Concurrent undo threw `version_conflict`.**
   - The kill test failed about 1 run in 4. Reconciliation and the redelivered provider event undid the same attempt at once, and the second write of the same `undo-void` ledger row lost its version. The reconcile run then counted an error.
   - Fix: `settle` re-reads the row and keeps a final result that is already stored.
   - Tests: two in `undo.test.ts`, one with void and one with capture then refund.
   - After the fix the kill test passed 8 of 8 runs.
   - Commit: `2298350`.
3. **[Rule 3, blocking] Commit header shortened.**
   - The plan's Task 2 subject is 76 characters, and commitlint `header-max-length` is 72.
   - The commit was made as `test(runtime): prove webhook-before-return and hold expiry races on pg`.
4. **Signature cases run over the real HTTP webhook route on PostgreSQL.**
   - They use a raw signed `fetch` to `/webhooks/controllable-payment/events` instead of the SDK fake host.
   - Missing, wrong, other-body and stale signatures each answer 401 and change nothing. A signed duplicate answers `{"duplicate":true}` and changes nothing.
5. **How the kill test boots.**
   - The parent boots in-process, seeds the checkout and starts it, then stops its kernel. A child (`kill-child.mjs`) boots on the same data folder and database through the `bootCommerce` reuse path and runs the browser complete call, and the parent kills it with SIGKILL. The parent then calls `restart()` and runs `reconcile_checkouts` through the race probe.
   - The kill test proves recovery through the reconcile service rather than waiting for the 60 s job.
6. **The races join `test:e2e` through `&& npm run test:races`, not by adding a glob to the parallel e2e run.**
   - This keeps the timing-sensitive races serial. `scripts/stage.mjs` and `scripts/ci-local.sh` were not edited.
7. **Store checkout helpers honor the route rate limit.**
   - The limit is one request per second per route. A refused call never reaches the handler, so the helpers wait for `retry-after` and send it again.
   - Faster serial runs hit 429 on back-to-back `start` calls. The tests were not weakened; product behavior is unchanged.
8. **Other small differences, recorded with Task 1:**
   - The `stub-ctx` settings type was widened to `string | number`.
   - The service is a second handler registration over the same function.
   - The job id uses a hyphen, as the plan's id pattern requires.

## TDD Gate Compliance

- Each task was committed once as `feat`, `fix` or `test` with its tests in the same commit, following the 05-33 precedent. There are no separate `test(...)` RED commits.
- RED evidence is stored in `stallforge-monorepo/.gsd/tdd-evidence/05-34/`, which ignores itself in git. Each file was checked with `gsd-tools check tdd-red-evidence`, and all three answered `RED_EVIDENCE_OK`:
  - `red1.json`: Task 1 reconcile, 21 of 23 failing before the implementation.
  - `red2.json`: concurrent finish, `order.placed` 2 !== 1.
  - `red3.json`: concurrent undo, `version_conflict`.
- The race tests in Tasks 2 and 3 are proofs over behavior that already existed. Their RED was real: race 1 and the kill test failed on PostgreSQL until the two fixes above.

## Verification Results

PostgreSQL 18 at `127.0.0.1:55432`, with `PG_PLUGIN_BUNDLE` pointing at the built database-postgres bundle. The bundle was not rebuilt, so the sha256 pin is unchanged.

**Task-level checks**
- Task 1:
  - `npm test -w @stallforge/orders`: 212 pass, 0 fail (final).
  - `npm run typecheck -w @stallforge/orders`: pass.
  - `npm run lint`: pass.
- Task 2:
  - The plan's command, `node --test packages/runtime/test/races/webhook-before-return.test.mjs packages/runtime/test/races/hold-expires-during-authorization.test.mjs`, gave 11 pass, 0 fail and 0 skipped.
  - `npm run test:import-boundary`: pass.
  - `npm run lint`: pass.
- Task 3:
  - `npm run test:races`: 14 pass, 0 fail, 0 skipped.
  - `npm run test:e2e`: e2e 19 pass, 0 fail, then races 14 pass, 0 fail.
  - `npm run test:import-boundary`, `npm run plan-ids:check` and `npm run brand:check`: all pass.

**Kill test stability:** 8 of 8 consecutive passes after the undo fix.

**Plan-level checks**

| Check | Result |
|-------|--------|
| `npm run lint` | pass (1035 files) |
| `npm run typecheck` | pass |
| `npm test` (without PostgreSQL variables) | 1959 pass, 0 fail, 156 skipped (PostgreSQL-only files) |
| `npm run test:races` | pass, see above |
| `npm run test:e2e` | pass, see above |
| `npm run test:route-policy` | pass |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| `test:conformance-pg` | 6 pass, 0 fail. Run as the same two files with `node --test --test-force-exit --test-concurrency=1`, because the npm script hangs on exit. |

**Intermittent failures before this plan (not caused by it)**
- One `npm run test:e2e` run with parallel e2e files had two failures. `inventory-race.e2e` hit a unique-constraint conflict while seeding tax-manual tax classes, and `pricing.e2e` hit an eventual-consistency timeout in the catalog price filter.
- Run serially, inventory-race passed. Pricing failed once and then passed twice on the current code, and passed twice on the base commit `49b42e0`.
- The next full `npm run test:e2e` passed completely.

**Also observed:** `npm run docs:check` fails with the same output before and after the docs change. The causes are in other pages (links that leave the docs folder, and an orphan `media.md`). It is not part of this plan's checks.

**Not run:** hosted CI.

## Self-Check: PASSED

- All six commits exist on `active-dev` and on `origin/active-dev`: `1b89452`, `3705c4b`, `7dea7a0`, `2298350`, `9a74f68`, `3ad8810`.
- The files listed above exist in the monorepo. No plan, phase or requirement numbers appear in monorepo files or commit messages (`plan-ids:check` passes).
- STATE.md, ROADMAP.md and REQUIREMENTS.md were not edited, and the outer repository was not committed.
