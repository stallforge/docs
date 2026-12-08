---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 16
subsystem: payments
tags: [orders, payment-ledger, tenders, payment-manual, refunds, postgres]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: checkout saga, payment ledger rows, capture modes, refunds, payment-manual provider, commerce boot
provides:
  - checkout with up to three tenders from any providers, split exactly against the server total
  - authorize-all-or-void-all with per-tender session keys, void rows and payment.void_failed
  - per-tender capture and refund planning with a ledger invariant checked before any provider call
  - GET /orders/:id/payments ledger listing with overall and per-tender summary
  - refund scoped to one tender through payment_id
  - repeat-safe payment-manual provider with the fail/pending token convention and partial refunds
  - PostgreSQL multi-provider e2e and the payment ledger docs page
affects: [checkout, payment plugins, admin order view, storefront checkout]

actuals:
  tasks: 3
  commits: 5

plan_head_before: 4f609d17c0efc3a1f204f2277a5edf41dcfea3a0
plan_head_after: 584d4ff068793764a2d106d605e697e0487a3301

tech-stack:
  added: []
  patterns:
    - ledger arithmetic lives in a pure module (ledger.ts) and is property-tested
    - multi-row provider operations claim pending part rows first, then call providers, then settle rows
    - per-tender keys are `<attempt>:<tender>`; part op_keys are `<op_key>:<tender>`

key-files:
  created:
    - plugins/orders/src/tenders.ts
    - plugins/orders/src/ledger.ts
    - plugins/orders/test/tenders.test.ts
    - plugins/orders/test/ledger.test.ts
    - packages/runtime/test/e2e/payments.e2e.test.mjs
    - docs/payment-ledger.md
  modified:
    - plugins/orders/plugin.json
    - plugins/orders/src/checkout.ts
    - plugins/orders/src/payments.ts
    - plugins/orders/src/draft.ts
    - plugins/orders/src/index.ts
    - plugins/orders/test/checkout.test.ts
    - plugins/orders/test/payments.test.ts
    - plugins/payment-manual/plugin.json
    - plugins/payment-manual/src/index.ts
    - plugins/payment-manual/test/payment-manual.test.ts
    - plugins/payment-manual/README.md
    - docs/plugins/orders.md
    - docs/start-here.md

key-decisions:
  - "Several tenders always open provider sessions with manual capture; money is captured after placement"
  - "A pending answer is refused when there are several tenders; a single tender may still go pending"
  - "Void rows carry attempt_id and a null order_id, so payments.order_id became nullable"
  - "Tokens are never stored: checkout_attempts.payment_session_id became a tenders json plan without tokens"
  - "Refunds run from the last tender back to the first unless payment_id pins one tender"

patterns-established:
  - "Plan money operations from the ledger and refuse invariant breaks as bad_input before any provider call"

requirements-completed: [PAY-03]

coverage:
  - id: D1
    description: One order paid by tenders from two providers whose amounts add up to the server total
    requirement: PAY-03
    verification:
      - kind: unit
        ref: plugins/orders/test/checkout.test.ts#two tenders from different providers place one order
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/payments.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D2
    description: A failing tender voids the tenders already held, releases stock and places no order
    requirement: PAY-03
    verification:
      - kind: unit
        ref: plugins/orders/test/tenders.test.ts
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/payments.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Ledger invariant (captured <= authorized, refunded <= captured, voided never captured) per tender
    requirement: PAY-03
    verification:
      - kind: unit
        ref: plugins/orders/test/ledger.test.ts#property test 200 seeds x 40 operations
        status: pass
    human_judgment: false
  - id: D4
    description: Refund across tenders and per tender, with the ledger summary route
    requirement: PAY-03
    verification:
      - kind: unit
        ref: plugins/orders/test/payments.test.ts#several tenders
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/payments.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D5
    description: payment-manual is repeat-safe and documents its token convention
    verification:
      - kind: unit
        ref: plugins/payment-manual/test/payment-manual.test.ts
        status: pass
      - kind: other
        ref: plugins/payment-manual/README.md, docs/payment-ledger.md
        status: pass
    human_judgment: false

duration: 75min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 16: Multi-Tender Payment Ledger and Hardened Manual Provider Summary

**Checkout accepts up to three tenders from any providers with authorize-all-or-void-all, the ledger enforces a per-tender invariant for capture and refund, and the manual provider is safe to call repeatedly.**

## Performance

- **Duration:** about 75 min
- **Completed:** 2026-12-06
- **Tasks:** 3
- **Files modified:** 19 (2192 insertions, 380 deletions)

## Accomplishments

- `payments` (one to three tenders) next to the single `payment` form; amounts must add up exactly to the server total, with at most one remainder tender; anything else is `bad_input` before a provider is called.
- Tenders are authorized in order with per-tender session keys; any decline, error or (with several tenders) pending answer voids every held tender, writes void rows, announces a failed void with `payment.void_failed`, releases stock and places no order.
- A pure ledger module computes totals, summaries and capture/refund plans and refuses any operation that would break the invariant; a property test runs 200 seeds of 40 random operations over three tenders.
- Capture fills tenders first to last; refund runs last to first or on one tender through `payment_id`; each share gets its own ledger row and provider key.
- `GET /orders/:id/payments` lists the ledger with overall and per-tender totals.
- `payment-manual`: one session per key, repeat-safe authorize/capture/void, `fail`/`pending` tokens (old `tok_` spellings kept), partial refunds up to the captured amount.
- PostgreSQL e2e with the manual provider and the SDK fake provider on one order; new docs page linked from Orders and Start here.

## Task Commits

1. **Task 1: Several tenders with authorize-all-or-void-all** — `dcce071` feat(orders): accept several tenders with authorize-all-or-void-all
2. **Task 2: Ledger invariants, per-tender refunds, hardened manual provider** — `b052589` feat(orders): enforce ledger invariants and refund per tender; `5962aac` feat(payment-manual): repeat calls safely and document the tokens
3. **Task 3: PostgreSQL proof and docs** — `a4987d6` test(runtime): prove several tenders on postgres; `584d4ff` docs: add the payment ledger page

All five commits are SSH-signed (good signature) with a DCO sign-off. Pushed `4f609d1..584d4ff` to `origin/active-dev`.

## TDD

- Task 1: the new tenders and checkout tests were run against the unchanged code in a throwaway detached worktree and failed (RED), then passed after the change (GREEN).
- Task 2: ledger tests were written with the pure module and iterated to green; payments and payment-manual tests were extended first for the per-tender refund and repeat-call behavior.
- Each commit was checked to be green on its own; `b052589` was verified in an isolated worktree against the earlier manual provider (orders 148/148).

## Deviations from Plan

1. **Schema:** `payments.order_id` is now nullable and `payments.attempt_id` plus `payments.tender` were added, so a void row can exist before any order. `checkout_attempts.payment_session_id` was replaced by a `tenders` json plan (no tokens). Both are additive or nullable on fresh tables; no data migration was needed in the alpha.
2. **Several tenders use manual capture at the provider** and a pending answer is refused when there is more than one tender (the pending tender is voided). Single-tender pending keeps its existing flow.
3. **A thrown provider error also fails the attempt** and voids held tenders, not only a declined answer.
4. **Capture-at-authorize single tender now writes a capture row at placement**; before, the ledger showed only the authorization for an order whose payment state was captured.
5. **Part keys:** capture and refund shares use op_key `<op_key>:<tender>`; the provider refund key is the Idempotency-Key plus `:<tender>` (a single-tender refund key is now `key:0`).
6. **Draft conversion** opens its session with key `<attempt>:0` instead of the order id, matching checkout.
7. **payment-manual partial refunds:** the provider previously refused a second refund on a refunded session; several refunds may now add up to the captured amount. `tok_fail`/`tok_pending` remain as aliases for `fail`/`pending`.
8. **`payment.void_failed` is not in the contracts event catalog**, the same as the existing `payment.capture_failed`; uncatalogued events are allowed.
9. **Commit header:** the planned `feat(payment-manual): repeat calls safely and document the token convention` is 75 characters and commitlint's 72-character limit rejected it; it landed as `... document the tokens`.
10. **The e2e test sets the fake provider's required `webhook_secret`** through the host and activates it through the API, because the fixture is refused at boot without it.

## Verification

| Command | Result |
| --- | --- |
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` (with PostgreSQL env) | root and 16 workspaces pass; runtime 1 failure: `read-model.e2e` cache `hit` vs `miss` under concurrent e2e runs, unrelated to payments; it passes when re-run serially |
| e2e set (`test/kernel/process.test.mjs test/e2e/*.e2e.test.mjs`) with `--test-concurrency=1 --test-force-exit` on PostgreSQL 18 | 19/19 pass, 0 skipped (payments, checkout, orders core included) |
| `npm run test:route-policy` | pass (122 routes, every one declares a policy) |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| `npm run docs:check` | new page clean; pre-existing findings unchanged (links out of docs folder, `media.md` and `slots/payment.md` orphans) |
| `npm run test:e2e` as the script (concurrent) | NOT RUN as such; run serially instead, per the session constraint |
| `test:conformance-pg` | NOT RUN (known exit hang) |
| Hosted CI | NOT RUN |

## Self-Check: PASSED

- Created files exist: tenders.ts, ledger.ts, their tests, payments.e2e.test.mjs, docs/payment-ledger.md.
- Commits `dcce071`, `b052589`, `5962aac`, `a4987d6`, `584d4ff` exist on `active-dev` and `origin/active-dev`.
- No plan, phase or requirement numbers in the monorepo; plugin sources import only the SDK and its money subpath; no new dependency.
- The `database-postgres` bundle was not rebuilt, so the image pin is unchanged.

## Known Risks

- `read-model.e2e` can flake under concurrent e2e runs (cache TTL timing); it is not related to this plan.
- A failed void leaves money held at a provider until someone reconciles from `payment.void_failed`.
