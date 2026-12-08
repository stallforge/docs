---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 01
subsystem: contracts
tags: [payment, file-storage, tax, slot-shapes, rfc, error-codes]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: composition seam (slots:call, plugins:call, money export)
provides:
  - payment slot shape 0.2.0 (client, provider_payload, pending, test_mode, not_supported)
  - file-storage slot shape 0.3.0 with streaming handlers
  - tax slot shape 0.3.0 with jurisdiction, rounding, postal_code
  - database shape case pinning row_absent duplicate-event dedupe
  - regenerated specs, surface, fixtures, payment template, slot docs
affects:
  - payment plugin implementations
  - file-storage plugins
  - tax plugins
  - checkout skeleton plans that consume these contracts

actuals:
  tokens: 20194
  tasks: 4
  commits: 5

plan_head_before: 1818ec40902950dc9cf7b6a52eba636b2f61dd03
plan_head_after: 6fab88af70ca747415de4698f2a2a87c7c1a8c41

tech-stack:
  added: []
  patterns:
    - RFC-first slot shape versioning before generators and fixtures
    - Optional additive fields keep existing plugins valid across shape bumps

key-files:
  created:
    - packages/contracts/rfc/0002-payment-session-contract.md
    - packages/contracts/rfc/0003-file-storage-streaming.md
    - packages/contracts/rfc/0004-tax-line-detail.md
    - .changeset/slot-contract-diffs.md
    - docs/slots/payment.md
    - docs/slots/file-storage.md
    - docs/slots/tax.md
  modified:
    - packages/contracts/slot-shapes/payment.json
    - packages/contracts/slot-shapes/file-storage.json
    - packages/contracts/slot-shapes/tax.json
    - packages/contracts/slot-shapes/database.json
    - packages/contracts/error-codes.json
    - packages/contracts/slots.json
    - packages/plugin-sdk/fixtures/fake-payment/index.mjs
    - packages/plugin-sdk/fixtures/slots/file-storage/index.mjs
    - packages/plugin-sdk/fixtures/slots/tax/index.mjs
    - packages/plugin-sdk/fixtures/slots/database/index.mjs

key-decisions:
  - "not_supported uses HTTP 501 (no closer precedent in the closed list)"
  - "Chunk size limit stated as MAX_MESSAGE_BYTES 1048576 from transport-loopback.mjs"
  - "voidPayment not_supported cases use order_id no-void so the fixture can still cancel other sessions"

patterns-established:
  - "Shape cases that need provider-specific refusal modes key off a documented order_id or token convention"
  - "Slot docs link to generated specs instead of copying handler tables"

requirements-completed: [PAY-02]

coverage:
  - id: D1
    description: Payment shape 0.2.0 with client, provider_payload, pending, test_mode and not_supported
    requirement: PAY-02
    verification:
      - kind: unit
        ref: npm test -w @stallforge/contracts
        status: pass
      - kind: unit
        ref: npm test -w @stallforge/plugin-sdk (fake payment suite)
        status: pass
    human_judgment: false
  - id: D2
    description: File-storage shape 0.3.0 with streaming upload and readChunk handlers
    verification:
      - kind: unit
        ref: npm test -w @stallforge/plugin-sdk (shape suites file-storage)
        status: pass
    human_judgment: false
  - id: D3
    description: Tax shape 0.3.0 with jurisdiction, rounding and postal_code; database row_absent dedupe case
    verification:
      - kind: unit
        ref: npm test -w @stallforge/plugin-sdk (shape suites tax and database)
        status: pass
    human_judgment: false
  - id: D4
    description: Regenerated specs, surface, fixtures, payment template and three slot docs pages
    verification:
      - kind: unit
        ref: npm run surface:check -w @stallforge/contracts && npm run templates:check -w @stallforge/plugin-template
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-05
status: complete
---

# Phase 05 Plan 01: Slot contract versioning Summary

**Payment, file-storage and tax slot contracts are versioned with accepted RFCs, regenerated surfaces and fixtures that exercise the new storefront session, streaming and tax-line fields.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-05T21:56:49Z
- **Completed:** 2026-12-05T22:02:00Z
- **Tasks:** 4/4
- **Files modified:** 28

## Accomplishments

- Accepted RFCs 0002–0004 and bumped payment to 0.2.0, file-storage and tax to 0.3.0.
- Added `not_supported` to the closed error list and pinned `row_absent` dedupe in the database shape.
- Regenerated specs/surface, updated fixtures and the payment template, and published three slot reference pages.

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Payment shape 0.2.0 diff (RFC first)** - `26e7f7d` (feat)
2. **Task 2: File-storage shape 0.3.0 with streaming handlers** - `850397a` (feat)
3. **Task 3: Tax shape 0.3.0 and database row_absent pin** - `428fd57` (feat)
4. **Task 4: Regenerate downstream, fixtures, template, docs** - `b381e95` (chore) + `6fab88a` (docs)

**Plan metadata:** skipped (commit_docs disabled)

## Files Created/Modified

- `packages/contracts/rfc/0002-payment-session-contract.md` - Accepted payment session contract RFC
- `packages/contracts/rfc/0003-file-storage-streaming.md` - Accepted streaming storage RFC
- `packages/contracts/rfc/0004-tax-line-detail.md` - Accepted tax line detail RFC
- `packages/contracts/slot-shapes/payment.json` - Shape 0.2.0
- `packages/contracts/slot-shapes/file-storage.json` - Shape 0.3.0 with nine handlers
- `packages/contracts/slot-shapes/tax.json` - Shape 0.3.0 with line detail
- `packages/contracts/slot-shapes/database.json` - Duplicate-event `row_absent` case
- `packages/contracts/error-codes.json` - `not_supported`
- `docs/slots/*.md` - Slot reference pages linking to generated specs

## Decisions Made

- `not_supported` uses HTTP 501; no closer unsupported-operation precedent existed in the list.
- Streaming chunk limit documents `MAX_MESSAGE_BYTES` (1048576) from `transport-loopback.mjs` because `limits.mjs` has no message-size constant.
- Fixture modes for new payment cases: `client` always returned; `provider_payload` settles like success; token `pending` returns pending; `order_id` `no-void` makes void answer `not_supported`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Keep closed list in sync when adding not_supported**
- **Found during:** Task 1 (Payment shape)
- **Issue:** `error-codes.test.mjs` requires `types/data-api.d.ts` and `schemas/data-api.schema.json` to match `error-codes.json`; event catalog status enum needed `pending`.
- **Fix:** Added `not_supported` to the type union and schema enum; added `pending` to `payment.status_changed` payload enum.
- **Files modified:** `packages/contracts/types/data-api.d.ts`, `packages/contracts/schemas/data-api.schema.json`, `packages/contracts/event-catalog.json`
- **Commit:** `26e7f7d`

**2. [Rule 3 - Blocking] Shape sync requires registry versions and handler examples**
- **Found during:** Task 4 (Regenerate)
- **Issue:** `slot-shapes:write` refused to run until `slots.json` versions matched and new file-storage handlers had examples.
- **Fix:** Bumped registry versions; added examples on streaming handlers; updated version pin test for payment/tax/file-storage.
- **Files modified:** `packages/contracts/slots.json`, `packages/contracts/slot-shapes/file-storage.json`, `packages/contracts/test/slot-shapes-all.test.mjs`
- **Commit:** `b381e95`

**3. [Rule 2 - Missing critical]** Database fixture must run the new row_absent case
- **Found during:** Task 4 (Regenerate)
- **Issue:** New database shape case uses `batch` + `row_absent`, but the reference fixture only supported insert/get/adjust.
- **Fix:** Extended the database fixture with unique-key migrate metadata and a minimal `batch` + `row_absent` path.
- **Files modified:** `packages/plugin-sdk/fixtures/slots/database/index.mjs`
- **Commit:** `b381e95`

**4. [Rule 1 - Bug] Client order_id expectation used underscore**
- **Found during:** Task 4 (Regenerate)
- **Issue:** Case expected `prov_o_client` while fixture builds `prov_${order_id}` → `prov_o-client`.
- **Fix:** Aligned the shape case expectation to `prov_o-client`.
- **Files modified:** `packages/contracts/slot-shapes/payment.json`
- **Commit:** `b381e95`

### Other notes

- Task 3 acceptance asked for no `data-api.schema.json` change vs plan-start tip; Task 1 already updated that file for `not_supported` (closed-list sync). Backends (`reference-store.mjs`, sqlite backend, postgres `data.ts`) were not changed for the `row_absent` pin.

## Threat Flags

None beyond the plan threat model. Mitigations T-5-04 and T-5-05 are encoded in payment/file-storage rule text and shape cases.

## Known Stubs

None.

## Self-Check: PASSED

- Found: RFCs 0002–0004, shapes at expected versions, docs pages, changeset
- Found commits: `26e7f7d`, `850397a`, `428fd57`, `b381e95`, `6fab88a` (all ancestors of HEAD)
- Verify: contracts, plugin-sdk, plugin-template, surface:check, plan-ids:check, lint, typecheck, test:conformance-sqlite all passed
- Push: `origin/active-dev` at `6fab88a`
- Hosted CI: NOT RUN

## Next Phase Readiness

Downstream checkout and payment-plugin plans can build against payment 0.2.0, file-storage 0.3.0 and tax 0.3.0. Research note that `row_absent` was “undeclared” is incorrect; it remains declared in the data API and is now also pinned by a database shape case.
