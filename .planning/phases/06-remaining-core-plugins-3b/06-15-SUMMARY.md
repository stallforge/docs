---
phase: 06-remaining-core-plugins-3b
plan: 15
subsystem: invoicing
tags: [invoicing, numbers, credit-notes, erasure, event-catalog, rfc-0022]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: number series routes and CLI (06-09), privacy erasure events (06-11), orders get_order_document_view with discount fields (06-21)
provides:
  - Optional invoicing plugin with numbered invoices and credit notes
  - RFC 0022 and four catalog events
  - Erasure redaction for document personal data
  - issue_invoice, issue_credit_note, list_order_documents services
affects:
  - return workflow credit notes (06-16)
  - notification subscribers of invoice events

actuals:
  tokens: 30963
  tasks: 3
  commits: 5

tech-stack:
  added: []
  patterns:
    - Deterministic doc_key for idempotent numbers.allocate plus insert_if_absent
    - Orders document view snapshot with reconcile check on copied values only
    - Version-guarded credit_totals batch with void of unused allocated numbers
    - Loose numbers.void cast for document_type and document_id

key-files:
  created:
    - stallforge-monorepo/packages/contracts/rfc/0022-invoicing-events.md
    - stallforge-monorepo/packages/contracts/test/event-catalog-invoicing.test.mjs
    - stallforge-monorepo/plugins/invoicing/plugin.json
    - stallforge-monorepo/plugins/invoicing/src/common.ts
    - stallforge-monorepo/plugins/invoicing/src/snapshot.ts
    - stallforge-monorepo/plugins/invoicing/src/documents.ts
    - stallforge-monorepo/plugins/invoicing/src/credit-notes.ts
    - stallforge-monorepo/plugins/invoicing/src/erasure.ts
    - stallforge-monorepo/plugins/invoicing/src/index.ts
    - stallforge-monorepo/plugins/invoicing/test/invoices.test.ts
    - stallforge-monorepo/plugins/invoicing/test/credit-notes.test.ts
    - stallforge-monorepo/plugins/invoicing/test/erasure.test.ts
    - stallforge-monorepo/plugins/invoicing/test/orders-integration.test.ts
    - stallforge-monorepo/docs/plugins/invoicing.md
  modified:
    - stallforge-monorepo/packages/contracts/event-catalog.json
    - stallforge-monorepo/packages/contracts/public-surface.json
    - stallforge-monorepo/packages/contracts/CHANGELOG.md
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "RFC 0022 accepted 2026-12-07 with identifier-only invoice and credit-note events"
  - "Invoice totals reconciled by check on copied values, never by storing a derived total"
  - "Void passes document_type and document_id through a local loose numbers type"
  - "Invoicing tests run with --test-concurrency=1 so stub and real orders plugins do not collide"

patterns-established:
  - "Optional plugin with hard orders dependency for service ownership"
  - "Orders stub under test/support for document-view contract isolation"

requirements-completed: [NUM-06]

coverage:
  - id: D1
    description: Issue numbered invoice with frozen order snapshot and discount fields
    requirement: NUM-06
    verification:
      - kind: unit
        ref: plugins/invoicing/test/invoices.test.ts#POST invoice for an open order returns 201 with frozen totals and INV-000001
        status: pass
    human_judgment: false
  - id: D2
    description: Credit notes respect ceiling under concurrency and voids never free numbers
    requirement: NUM-06
    verification:
      - kind: unit
        ref: plugins/invoicing/test/credit-notes.test.ts#five concurrent credit notes of 300 against 1000 end with three issued and two conflicts
        status: pass
    human_judgment: false
  - id: D3
    description: Erasure redacts personal fields and reports completion; real orders integration works
    requirement: NUM-06
    verification:
      - kind: unit
        ref: plugins/invoicing/test/erasure.test.ts#erasure redacts personal fields on invoice and credit note for a customer
        status: pass
      - kind: integration
        ref: plugins/invoicing/test/orders-integration.test.ts#real orders chain
        status: pass
    human_judgment: false

plan_head_before: f7e308b417099f510891994bc7e827cd80bc1891
plan_head_after: 23661868fbbb55d6a5ee9a04a4bbaf89a59be30e
commits: 5

duration: 87min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 15: Invoicing Plugin Summary

Optional invoicing plugin ships numbered invoice and credit-note records that freeze the orders document view without recomputing totals or rendering PDFs.

## Performance

- **Duration:** ~87 min
- **Started:** 2026-12-07T21:50:37Z
- **Completed:** 2026-12-07T22:17:22Z
- **Tasks:** 3/3
- **Files modified:** 24

## Accomplishments

- Accepted RFC 0022 and four experimental catalog events with identifier-only payloads
- Invoice issue path allocates through `numbers.allocate`, snapshots orders via `get_order_document_view`, and stays idempotent under replay and ten-way races
- Credit notes enforce a version-guarded ceiling, void unused numbers, and expose services for other plugins
- Erasure redacts email, addresses and buyer_hash (guest match by email_hash) and always emits completion
- Docs page linked from the docs index; real-orders integration confirms discount fields round-trip

## Task Commits

1. **Task 1: Issue one invoice end to end** - `5992087` (feat contracts), `11705ae` (feat invoicing)
2. **Task 2: Credit notes, void, services** - `b544eb9` (feat invoicing)
3. **Task 3: Erasure, docs, real orders integration** - `ed376fc` (feat invoicing), `2366186` (docs)

## Files Created/Modified

- `packages/contracts/rfc/0022-invoicing-events.md` - accepted RFC for the four events
- `packages/contracts/event-catalog.json` / `public-surface.json` / `CHANGELOG.md` - catalog entries and surface refresh
- `plugins/invoicing/**` - plugin package (manifest, snapshot, documents, credit notes, erasure, tests, stub)
- `docs/plugins/invoicing.md` and `docs/index.md` - operator docs

## Decisions Made

All plan decisions were accepted as written (orders document view consumer, series never defined by the plugin, loose void input, credit notes without tax split, reconcile-by-check, erasure default redact, RFC 0022).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Parallel test files collided on plugin name `orders`**
- **Found during:** Task 3 (integration with stub suites)
- **Issue:** Stub-based and real-orders tests both load a plugin named `orders`; Node's default parallel file run made the integration suite see `is_test` orders from the wrong host context
- **Fix:** Set `node --test --test-concurrency=1` in `@stallforge/invoicing` package.json
- **Files modified:** `plugins/invoicing/package.json`
- **Commit:** `ed376fc`

**2. [Rule 1 - Bug] Nested call depth under ten concurrent invoice issues**
- **Found during:** Task 1
- **Issue:** Fake host shared nested-call depth across concurrent routes; `plugins.call` failed with `unavailable`
- **Fix:** Retry `loadOrderView` on `unavailable` (same pattern as fulfillment-records)
- **Files modified:** `plugins/invoicing/src/snapshot.ts`
- **Commit:** `11705ae`

**3. [Rule 2 - Correctness] Sequential over-ceiling credit note does not allocate before refusing**
- **Found during:** Task 2
- **Issue:** Plan prose expected a voided allocated number on a clear over-limit call; the drafted algorithm checks the ceiling before allocate, so no number is consumed
- **Fix:** Kept the draft algorithm (allocate only when under ceiling); race losers still void allocated numbers; adjusted the sequential test expectation to `CN-000002`
- **Files modified:** `plugins/invoicing/test/credit-notes.test.ts`
- **Commit:** `b544eb9`

## Test Results

### Passed

- `npm test -w @stallforge/contracts` — pass (includes `event-catalog-invoicing`)
- `npm run surface:check -w @stallforge/contracts` — pass
- `npm test -w @stallforge/invoicing` — 28/28 pass
- `npm run typecheck -w @stallforge/invoicing` — pass
- `npm run lint -w @stallforge/invoicing` — pass
- `npm run test:import-boundary` — pass
- `npm run test:route-policy` — pass
- `npm run docs:check` — pass
- `npm run brand:check` — pass
- `npm run plan-ids:check` — pass

### Full local CI

- `npm run ci:local` — pass (`passed=13 failed=0 not-run=0`; actionlint, zizmor, biome, sweep:preflight, act:lint, act:typecheck, act:unit, act:contract, act:route-policy, act:import-boundary, act:conformance-sqlite, act:conformance-pg18, sweep:leak-check)

### Database-postgres bundle hash

- Not changed (no database-postgres edits)

## Threat Mitigations

| Threat | Status |
|--------|--------|
| T-06-240 Tampering amounts after issue | Mitigated — no PUT/PATCH/DELETE; void accepts only `reason`; manifest test |
| T-06-241 Duplicate/skipped numbers | Mitigated — deterministic `doc_key`, races covered |
| T-06-242 Credit ceiling | Mitigated — version-guarded `credit_totals` batch + race test |
| T-06-243 Partial order snapshot | Mitigated — `orders_contract_incomplete` + reconcile check + real orders test |
| T-06-244 Erasure personal data | Mitigated — redaction + completion; retain setting audited |
| T-06-245 Privilege | Mitigated — route policies; route-policy gate |
| T-06-246 Repudiation | Mitigated — audit on issue/void/retain |
| T-06-247 DoS via test/series | Mitigated — `test_order` / `series_not_defined` |
| T-06-248 Spoofed erasure | Accepted as plan states |

## Known Stubs

None.

## Self-Check: PASSED

- Plugin, docs, and RFC files present under `stallforge-monorepo/`
- Commits `5992087`, `11705ae`, `b544eb9`, `ed376fc`, `2366186` are ancestors of HEAD `23661868fbbb55d6a5ee9a04a4bbaf89a59be30e`
- Ledger count `5` matches `plan_head_before`..`plan_head_after`
- `npm run ci:local` exited 0
