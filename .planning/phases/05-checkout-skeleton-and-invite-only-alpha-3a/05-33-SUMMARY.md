---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 33
subsystem: orders
tags: [checkout, recovery, undo, attempts, provider-events, idempotency]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: inbound once-only claim, multi-tender ledger, pending orders, stock holds
provides:
  - automatic payment undo (void when supported, otherwise capture then refund) with keyed ledger steps
  - checkout split into start and complete halves; authorization persisted on the attempt row before later steps
  - provider payment events consumed once, finishing the owning attempt through the browser completion path
  - checkout recovery docs section
affects: [reconciliation job (05-34), real payment provider plugin]

actuals:
  tasks: 3
  commits: 4
  tests_orders_package: 185 pass, 0 fail

plan_head_before: 9b8f50d
plan_head_after: 49b42e0

## Performance

- Executor was interrupted by a machine restart after its last commit and before writing this summary.
- Completion was verified and this summary written by the orchestrator in the same session.

## Task Commits

1. **Task 1: automatic payment undo** - `30dd16d` (feat(orders): undo payments automatically)
2. **Task 2: start and complete halves** - `7ff18cd` (feat(orders): split checkout into start and complete halves)
3. **Task 3: provider events consumer** - `5f2f785` (feat(orders): consume provider payment events once)
4. **Docs** - `49b42e0` (docs: describe attempt states, undo and provider events)

## Files Created/Modified

- `plugins/orders/src/undo.ts`, `plugins/orders/src/attempt.ts`, `plugins/orders/src/provider-events.ts`, `plugins/orders/src/types.ts`
- `plugins/orders/src/checkout.ts`, `plugins/orders/src/index.ts`, `plugins/orders/src/payments.ts`, `plugins/orders/src/tenders.ts`
- `plugins/orders/checkout-attempt-fields.json`, `plugins/orders/plugin.json`
- `plugins/orders/test/undo.test.ts`, `plugins/orders/test/attempt.test.ts`, `plugins/orders/test/provider-events.test.ts`, `plugins/orders/test/support/stub-ctx.ts`, `plugins/orders/test/support/route-host.ts`
- `docs/checkout-races.md`, `docs/plugins/orders.md`, `docs/api.md`

## Decisions Made

- Automatic undo follows the owner rule: void when the provider supports it; otherwise capture the authorized payment and refund it. Each step is a keyed ledger row, so a repeated undo never repeats a finished step.
- A decline from a provider event never ends an attempt; an event can only open or cancel a pending order.

## Deviations from Plan

None recorded by the executor (it did not finish). Checked by the orchestrator against the plan's verify commands.

## Verification Results

- `npm test -w @stallforge/orders`: 185 pass, 0 fail
- `npm run typecheck -w @stallforge/orders`: pass
- `npm run test:route-policy`: exit 0
- `npm run lint`: pass (1023 files)
- `npm run plan-ids:check`, `npm run brand:check`: pass
- Required test cases present: capture-then-refund fallback (undo.test.ts), stop-after-authorization with provider reference on the attempt row (attempt.test.ts), repeated provider event changes nothing (provider-events.test.ts)
- Not run: `test:conformance-pg` (known to hang on exit), PostgreSQL e2e for this plan (no e2e file in plan scope), hosted CI

## Self-Check: PASSED
</contents>
