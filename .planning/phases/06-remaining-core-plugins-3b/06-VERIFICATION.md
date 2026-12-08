---
phase: 06-remaining-core-plugins-3b
verified: 2026-12-08T06:19:47Z
status: passed
score: 5/5 must-haves verified
covered_files:
  - .planning/phases/06-remaining-core-plugins-3b/06-00-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-00-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-01-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-01-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-02-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-02-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-03-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-03-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-04-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-04-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-05-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-05-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-06-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-06-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-07-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-07-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-08-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-08-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-09-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-09-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-10-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-10-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-11-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-11-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-12-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-12-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-13-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-13-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-14-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-14-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-15-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-15-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-16-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-16-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-17-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-17-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-18-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-18-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-19-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-19-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-20-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-20-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-21-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-21-SUMMARY.md
  - .planning/phases/06-remaining-core-plugins-3b/06-22-PLAN.md
  - .planning/phases/06-remaining-core-plugins-3b/06-22-SUMMARY.md
  - stallforge-monorepo/packages/contracts/src/net/blocked-address.mjs
  - stallforge-monorepo/packages/runtime/src/http/bulk.routes.mjs
  - stallforge-monorepo/packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs
  - stallforge-monorepo/packages/runtime/test/http/cache-headers.test.mjs
  - stallforge-monorepo/packages/runtime/test/kernel/housekeeping.test.mjs
  - stallforge-monorepo/plugins/cart/src/discounts.ts
  - stallforge-monorepo/plugins/customer-accounts/src/auth.ts
  - stallforge-monorepo/plugins/customer-accounts/src/privacy.ts
  - stallforge-monorepo/plugins/email-resend/plugin.json
  - stallforge-monorepo/plugins/fulfillment-records/src/actions.ts
  - stallforge-monorepo/plugins/fulfillment-records/src/fulfillments.ts
  - stallforge-monorepo/plugins/fulfillment-records/src/timeline.ts
  - stallforge-monorepo/plugins/inventory/src/restock.ts
  - stallforge-monorepo/plugins/media/src/signing.ts
  - stallforge-monorepo/plugins/notification-templates/src/queue.ts
  - stallforge-monorepo/plugins/notification-templates/src/render.ts
  - stallforge-monorepo/plugins/orders/src/services.ts
  - stallforge-monorepo/plugins/outbound-webhooks/src/pipeline.ts
  - stallforge-monorepo/plugins/privacy-retention/src/erasure.ts
  - stallforge-monorepo/plugins/promotions/src/apply.ts
  - stallforge-monorepo/plugins/promotions/src/window.ts
  - stallforge-monorepo/plugins/promotions/test/race.test.ts
  - stallforge-monorepo/plugins/returns/plugin.json
  - stallforge-monorepo/plugins/translations/src/chain.ts
covered_digest: "v4:sha256:10f824e3a12eff972deb6f931b51717170b99c5cecb3b52d6f2b04e60237e4b2"
behavior_unverified: 0
overrides_applied: 1
overrides:
  - must_have: "Optional mail-transport scan profile for hash-pinned image plugins"
    reason: "06-19 Task 3 optional and owner-deferred; T-06-325 and T-06-326 accepted in 06-SECURITY.md (threats_open 0). Channel routing and header-only secret substitution shipped."
    accepted_by: "owner"
    accepted_at: "2026-12-08T00:00:00Z"
decision_coverage:
  honored: 19
  total: 19
  not_honored: []
gaps: []
deferred:
  - truth: "Detach refuses or maps orders in plugin-owned states"
    addressed_in: "Phase 7"
    evidence: "ROADMAP risk P-30 spans phases 6 and 7; Phase 7 owns PLD-05 and operator detach/install (SC1 'detach keeps its data'). Fulfillment-records adds no states (06-03 N/A). Returns adds return states but detach refuse/map gate is not in Phase 6 loader."
behavior_unverified_items: []
---

# Phase 6: Remaining core plugins (3b) Verification Report

**Phase Goal:** The rest of the required core plugins ship on the same SDK so a store is complete on install: discounts, notifications, outbound webhooks, customer accounts, fulfillment and refunds, translations, privacy, bulk APIs.

**Verified:** 2026-12-08T06:19:47Z  
**Status:** passed  
**Re-verification:** No — initial verification completed after prior resource_exhausted attempt

**Notes carried from orchestrator:** `06-VALIDATION.md` is Nyquist-compliant; `06-SECURITY.md` has `threats_open: 0` with T-06-325/326 accepted (owner deferred 06-19 Task 3); `npm run ci:local` → 13/13 PASS (2026-12-08).

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | ------- | ---------- | -------------- |
| 1 | Operator creates percentage, fixed-amount and free-shipping codes with min subtotal, validity window, usage limits/targets; one code per cart; discount reduces taxable amount before tax; validity in store TZ around DST/boundary; usage caps hold under concurrent redemption | ✓ VERIFIED | Types in `promotions/src/admin.ts` + `apply.ts`; taxable path via cart pre-tax `discount` on lines (`cart/src/index.ts` + `totals.ts`); `window.ts` DST/boundary; `race.test.ts` concurrent redemption. Spot-check: `@stallforge/promotions` 34 pass (incl. concurrent + DST) |
| 2 | Subscribed endpoint receives signed webhooks (HMAC-SHA256 over timestamp+body, rotation overlap) from outbox with envelope, allow-listed snapshot, event id and sequence; retries ~24h then dead-letter; private/redirected addresses blocked (DNS rebinding + IPv4-mapped IPv6 negative tests); admin delivery log with replay | ✓ VERIFIED | `pipeline.ts` HMAC + `RETRY_DELAYS_MINUTES` + dead_letter; `replayDelivery` in routes; host `blocked-address` + e2e `outbound-webhooks-egress.e2e.test.mjs` covers private DNS, mapped IPv6, rebinding. Spot-check: `@stallforge/outbound-webhooks` 24 pass |
| 3 | Customer manages profile/addresses, views orders, resets password, claims guest orders after email verification, merges guest cart on login, export/deletion; erasure event flow completes only when every listed plugin reports; retention per data class with keep-forever warning; consent stores timestamp and policy version | ✓ VERIFIED | `customer-accounts` auth/profile/privacy; `privacy-retention` erasure + expected_erasure_plugins; consent `policy_version`; keep-forever warning tests. Spot-check: `@stallforge/privacy-retention` 30 pass |
| 4 | Operator fulfills in part, refunds/cancels through payment actions (releasing reservations), edits shipping address of unfulfilled order via order-change ledger with audit, adds notes, sees timeline from transition log | ✓ VERIFIED | `fulfillment-records` create/partial/concurrent guards, refund/cancel/contact/notes/timeline; orders `cancel_order`/`refund_order` + restock on cancel; returns plugin for FUL-03. Spot-check: `@stallforge/fulfillment-records` 38 pass. Detach/state-map clause deferred → Phase 7 (see Deferred) |
| 5 | Notification templates per store/locale/event with logic-less escaping renderer, four defaults + sample preview, messages in viewable outbox (reset links redacted after 24h); translations fall back by locale chain; private files only via signed expiring URLs; bulk APIs take idempotency keys; housekeeping prunes only operational tables; cache headers/purge; `no-store` on private routes | ✓ VERIFIED | `escapeHtml` + redact; translations `localeChain`; media signing; `bulk.routes.mjs` Idempotency-Key + atomic:false; housekeeping test proves audit/plugin tables survive; cache-headers `no-store` tests. Spot-checks PASS |

**Score:** 5/5 truths verified (0 present, behavior-unverified)

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Detach refuses or maps orders in plugin-owned states | Phase 7 | ROADMAP P-30 (phases 6, 7); Phase 7 PLD-05 / SC1 detach; fulfillment adds no states; returns states lack Phase 6 refuse/map gate |

### Required Artifacts

gsd `verify.artifacts` against planning ROOT returns empty for monorepo paths (same polyrepo layout as Phase 4). Artifacts checked under `stallforge-monorepo/`:

| Artifact | Expected | Status | Details |
| -------- | ----------- | ------ | ------- |
| `plugins/promotions/` | Discount codes + apply | ✓ VERIFIED | plugin.json + apply/window/admin + race tests |
| `plugins/outbound-webhooks/` | Signed delivery | ✓ VERIFIED | pipeline/routes/urls + e2e egress |
| `plugins/customer-accounts/` | Auth, profile, groups, privacy | ✓ VERIFIED | auth/tokens/profile/privacy/groups |
| `plugins/fulfillment-records/` | Partial fulfill, refund, timeline | ✓ VERIFIED | fulfillments/actions/timeline/erasure |
| `plugins/notification-templates/` | Templates, outbox, redact | ✓ VERIFIED | render/queue/delivery/redact |
| `plugins/translations/` + `exchange-rate-manual/` | Locale chain + rates | ✓ VERIFIED | chain.ts + slot claim |
| `plugins/privacy-retention/` | Erasure flow, consent, retention | ✓ VERIFIED | erasure/consent/policies/ledger |
| `plugins/media/` | Private signed URLs | ✓ VERIFIED | uploads/content/signing |
| `packages/runtime` bulk/cache/hkp | Batch, headers, prune | ✓ VERIFIED | bulk.routes, cache-headers, housekeeping |
| `plugins/returns/` + `invoicing/` + `email-resend/` | Returns, invoices, email slot | ✓ VERIFIED | substantive plugins + tests |
| `plugins/orders` + inventory restock | Services + cancel restock | ✓ VERIFIED | services.ts + restock.ts |

### Key Link Verification

gsd `verify.key-links` false-negatives on SDK indirection (no direct file import). Manual wiring:

| From | To | Via | Status | Details |
| ---- | --- | ---- | ------ | ------- |
| promotions `apply.ts` | cart `set_adjustments` | `plugins.call` | ✓ WIRED | source `"promotion"` + rule object |
| cart totals | tax slot | discount subtracted before calculate | ✓ WIRED | line `discount` pre-tax |
| outbound-webhooks activate | pipeline fanOut/deliverDue | events.on + job | ✓ WIRED | index imports pipeline |
| pipeline | host network | `sdk.network.fetch` | ✓ WIRED | maps `network_address_denied` → blocked |
| customer-accounts | sessions/crypto | `issue_customer` / `password_hash` | ✓ WIRED | auth.ts |
| privacy-retention | erasure subscribers | `privacy.erasure_requested` emit | ✓ WIRED | expected plugin list gate |
| fulfillment-records | orders services | cancel/refund/contact/timeline | ✓ WIRED | actions.ts / timeline.ts |
| returns | orders + inventory + invoicing | set_return_state / restock / credit note | ✓ WIRED | links/receipt/refunds |
| notification-templates | notification slot | `slots.call` channel email | ✓ WIRED | delivery.ts → email-resend |
| bulk.routes | route layer | per-op `layer.fetch` | ✓ WIRED | derived Idempotency-Key |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| promotions apply | code uses / adjustments | `data.batch` + cart services | Yes | ✓ FLOWING |
| webhook deliveries | envelope body | outbox event → fanOut row → fetch | Yes | ✓ FLOWING |
| erasure status | missing plugins | settings + completion events | Yes | ✓ FLOWING |
| fulfillment timeline | merged entries | orders ledger + local tables | Yes | ✓ FLOWING |
| notification outbox | rendered bodies | templates + escapeHtml | Yes | ✓ FLOWING |
| media content | file bytes | file-storage slot + HMAC gate | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Concurrent discount + DST windows | `npm test -w @stallforge/promotions` | 34 pass | ✓ PASS |
| Webhook delivery / URLs / private IP | `npm test -w @stallforge/outbound-webhooks` | 24 pass | ✓ PASS |
| Erasure / keep-forever / consent | `npm test -w @stallforge/privacy-retention` | 30 pass | ✓ PASS |
| Partial fulfill / refund / timeline | `npm test -w @stallforge/fulfillment-records` | 38 pass | ✓ PASS |
| no-store on non-public | `node --test --test-name-pattern='non-public route is no-store' .../cache-headers.test.mjs` | 1 pass | ✓ PASS |
| Private signed media | `npm test -w @stallforge/media` | 26 pass | ✓ PASS |
| Locale chain | `npm test -w @stallforge/translations` | 11 pass | ✓ PASS |
| HTML escape renderer | `npm test -w @stallforge/notification-templates` | 29 pass | ✓ PASS |

### Probe Execution

| Probe | Command | Result | Status |
| ----- | ------- | ------ | ------ |
| — | — | No phase-declared `scripts/*/tests/probe-*.sh` | SKIP |

### Requirements Coverage

All 76 phase requirement IDs appear in REQUIREMENTS.md and are claimed by exactly one plan (empty-requirement plans 06-10/11/18–21 are intentional host prerequisites). None orphaned.

| Requirement | Source Plan | Status | Evidence |
| ----------- | ---------- | ------ | -------- |
| PRM-01..05, COR-16 | 06-00 | ✓ SATISFIED | promotions + cart discount path |
| WHK-01..09, COR-19 | 06-01 | ✓ SATISFIED | outbound-webhooks + host egress |
| CUS-01..05, COR-24 | 06-02 | ✓ SATISFIED | customer-accounts |
| FUL-01..02, ORD-07..09, ORD-11, COR-13 | 06-03 | ✓ SATISFIED | fulfillment-records; COR-13 out-of-core returns → 06-16 |
| NTF-01..06, HKP-03 | 06-04 | ✓ SATISFIED | notification-templates |
| COR-18, CDM-12, CUR-01..02 | 06-05 | ✓ SATISFIED | translations + exchange-rate-manual |
| RET-01..06, LEG-01 | 06-06 | ✓ SATISFIED | privacy-retention |
| SEC-10, MED-01..03, MED-05 | 06-07 | ✓ SATISFIED | media |
| COR-21, PRF-08, HKP-01..02, HKP-04 | 06-08 | ✓ SATISFIED | bulk + cache + housekeeping |
| RBC-06, MTS-12..13 | 06-09 | ✓ SATISFIED | settings/tenancy/numbers/narrowing |
| CAT-03, CAT-05, PRD-04, PRD-07, SHP-03..04 | 06-12 | ✓ SATISFIED | catalog + shipping-manual |
| COR-23, TAX-04, INV-05 | 06-13 | ✓ SATISFIED | cart.updated, tax customer, low-stock |
| INV-03 | 06-14 | ✓ SATISFIED | allocation-strategy |
| NUM-06 | 06-15 | ✓ SATISFIED | invoicing |
| COR-22, FUL-03 | 06-16 | ✓ SATISFIED | returns |
| COR-15 | 06-17 | ✓ SATISFIED | email-resend |
| CUS-06..07 | 06-22 | ✓ SATISFIED | export/deletion + groups |
| (host enablers) | 06-10, 06-11, 06-18..21 | ✓ SATISFIED | SDK sessions/crypto, customers 0.2, egress, channel routing, restock, orders 0.2 |

**Coverage:** 76/76 phase requirement IDs accounted for (0 missing from REQUIREMENTS.md, 0 unclaimed by plans).

### Decision Coverage

All trackable CONTEXT.md decisions are honored by shipped artifacts (`honored: 19/19`, `blocking: false`).

### Test Quality Audit

| Area | Linked Req | Active | Skipped | Circular | Assertion Level | Verdict |
|------|-----------|--------|---------|----------|-----------------|---------|
| promotions race | PRM-02 | yes | none observed | no | behavioral (exact success counts) | PASS |
| webhook egress e2e | WHK-07 | yes | none | no | behavioral (blocked statuses) | PASS |
| privacy erasure | RET-02/03 | yes | none | no | behavioral (pending→complete) | PASS |
| fulfillment concurrent | FUL-01 | yes | none | no | behavioral | PASS |
| 06-19 Task 3 mail-transport | — | deferred | N/A | — | — | override (optional) |

**Disabled tests on requirements:** 0 blockers  
**Circular patterns detected:** 0  
**Insufficient assertions:** 0 blockers (existence-only not sole proof for SC behaviors)

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| — | — | No TBD/FIXME/XXX in sampled Phase 6 plugin `src/` | — | — |

### Human Verification Required

N/A — Infrastructure/plugin phase with no user-facing admin/storefront UI (Phase 7). Acceptance criteria are covered by automated package tests and named spot-checks above. No `<human-check>` blocks in PLAN files. No PRESENT_BEHAVIOR_UNVERIFIED truths.

### Gaps Summary

No blocking gaps. One deferred item (detach refuse/map for plugin-owned states) is owned by Phase 7 per ROADMAP P-30. Optional 06-19 Task 3 mail-transport scan is overridden (owner-accepted).

---

_Verified: 2026-12-08T06:19:47Z_  
_Verifier: Claude (gsd-verifier)_
