---
phase: "06"
slug: "remaining-core-plugins-3b"
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-08"
updated: "2026-12-08"
---

# Phase 06 — Validation Strategy

> Per-phase validation contract reconstructed after execution (State B). Source: 23 PLAN/SUMMARY pairs, `06-RESEARCH.md` Validation Architecture, and Nyquist audit runs on `stallforge-monorepo` (`active-dev`) on 2026-12-08.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node --test`) across workspaces and plugins |
| **Config file** | none; root `package.json` `scripts.test` and per-workspace `test` scripts |
| **Quick run command** | `npm test -w @stallforge/<pkg>` or `node --test <path>` for the touched package |
| **Full suite command** | `npm test` then `npm run test:contract`, `test:route-policy`, `test:import-boundary`, `test:conformance-sqlite`, `test:conformance-pg`, `test:races` |
| **Done gate** | `npm run ci:local` |
| **Estimated runtime** | quick under 60s per package; full suite minutes via `ci:local` |

---

## Sampling Rate

- **After every task commit:** quick run for the touched package(s).
- **After every plan wave:** package suite plus `test:import-boundary` / `test:route-policy` when the plan touches routes or imports.
- **Phase gate:** `npm run ci:local` plus `plan-ids:check`, `brand:check`, `docs:check` as listed in plan verify blocks.
- **Max feedback latency:** quick run under 60 seconds.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 06-00-01 | 00 | 1 | PRM-01, PRM-02, PRM-03, PRM-04, PRM-05, COR-16 | T-06-90 | N/A | unit | `npm test -w @stallforge/cart && npm run typecheck -w @stallforge/cart && npm run lint -...` | ✅ | ✅ green |
| 06-00-02 | 00 | 1 | PRM-01, PRM-02, PRM-03, PRM-04, PRM-05, COR-16 | T-06-90 | N/A | unit | `npm test -w @stallforge/cart && npm test -w @stallforge/catalog && npm test -w @stallfo...` | ✅ | ✅ green |
| 06-00-03 | 00 | 1 | PRM-01, PRM-02, PRM-03, PRM-04, PRM-05, COR-16 | T-06-90 | N/A | unit | `npm test -w @stallforge/promotions && npm run typecheck -w @stallforge/promotions && np...` | ✅ | ✅ green |
| 06-01-01 | 01 | 2 | WHK-01, WHK-02, WHK-03, WHK-04, WHK-05, WHK-06 | T-06-04 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/outbound-webhooks && npm run typecheck -w @stallforge/outbound-...` | ✅ | ✅ green |
| 06-01-02 | 01 | 2 | WHK-01, WHK-02, WHK-03, WHK-04, WHK-05, WHK-06 | T-06-04 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/outbound-webhooks && npm run typecheck -w @stallforge/outbound-...` | ✅ | ✅ green |
| 06-01-03 | 01 | 2 | WHK-01, WHK-02, WHK-03, WHK-04, WHK-05, WHK-06 | T-06-04 | SSRF deny / PII redact / authz as applicable | integration | `npm test -w @stallforge/outbound-webhooks && npm run typecheck -w @stallforge/outbound-...` | ✅ | ✅ green |
| 06-02-01 | 02 | 5 | CUS-01, CUS-02, CUS-03, CUS-04, CUS-05, COR-24 | T-06-09 | N/A | unit | `npm test -w @stallforge/customer-accounts && npm run typecheck -w @stallforge/customer-...` | ✅ | ✅ green |
| 06-02-02 | 02 | 5 | CUS-01, CUS-02, CUS-03, CUS-04, CUS-05, COR-24 | T-06-09 | N/A | unit | `npm test -w @stallforge/customer-accounts && npm run typecheck -w @stallforge/customer-...` | ✅ | ✅ green |
| 06-02-03 | 02 | 5 | CUS-01, CUS-02, CUS-03, CUS-04, CUS-05, COR-24 | T-06-09 | N/A | smoke | `npm test -w @stallforge/customer-accounts && npm run lint -w @stallforge/customer-accou...` | ✅ | ✅ green |
| 06-03-01 | 03 | 4 | FUL-01, FUL-02, ORD-07, ORD-08, ORD-09, ORD-11 | T-06-80 | N/A | unit | `npm test -w @stallforge/fulfillment-records && npm run typecheck -w @stallforge/fulfill...` | ✅ | ✅ green |
| 06-03-02 | 03 | 4 | FUL-01, FUL-02, ORD-07, ORD-08, ORD-09, ORD-11 | T-06-80 | N/A | unit | `npm test -w @stallforge/fulfillment-records && npm run typecheck -w @stallforge/fulfill...` | ✅ | ✅ green |
| 06-03-03 | 03 | 4 | FUL-01, FUL-02, ORD-07, ORD-08, ORD-09, ORD-11 | T-06-80 | N/A | smoke | `npm test -w @stallforge/fulfillment-records && npm run typecheck -w @stallforge/fulfill...` | ✅ | ✅ green |
| 06-04-01 | 04 | 4 | NTF-01, NTF-02, NTF-03, NTF-04, NTF-05, NTF-06 | T-06-140 | N/A | unit | `npm test -w @stallforge/notification-templates && npm run typecheck -w @stallforge/noti...` | ✅ | ✅ green |
| 06-04-02 | 04 | 4 | NTF-01, NTF-02, NTF-03, NTF-04, NTF-05, NTF-06 | T-06-140 | N/A | unit | `npm test -w @stallforge/notification-templates && npm run typecheck -w @stallforge/noti...` | ✅ | ✅ green |
| 06-05-01 | 05 | 4 | COR-18, CDM-12, CUR-01, CUR-02 | T-06-21 | N/A | unit | `npm test -w @stallforge/exchange-rate-manual && npm run typecheck -w @stallforge/exchan...` | ✅ | ✅ green |
| 06-05-02 | 05 | 4 | COR-18, CDM-12, CUR-01, CUR-02 | T-06-21 | N/A | unit | `npm test -w @stallforge/translations && npm run typecheck -w @stallforge/translations &...` | ✅ | ✅ green |
| 06-05-03 | 05 | 4 | COR-18, CDM-12, CUR-01, CUR-02 | T-06-21 | N/A | smoke | `npm test -w @stallforge/exchange-rate-manual && npm test -w @stallforge/translations &&...` | ✅ | ✅ green |
| 06-06-01 | 06 | 7 | RET-01, RET-02, RET-03, RET-04, RET-05, RET-06 | T-06-170 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/privacy-retention && npm run typecheck -w @stallforge/privacy-r...` | ✅ | ✅ green |
| 06-06-02 | 06 | 7 | RET-01, RET-02, RET-03, RET-04, RET-05, RET-06 | T-06-170 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/privacy-retention && npm run typecheck -w @stallforge/privacy-r...` | ✅ | ✅ green |
| 06-06-03 | 06 | 7 | RET-01, RET-02, RET-03, RET-04, RET-05, RET-06 | T-06-170 | SSRF deny / PII redact / authz as applicable | smoke | `npm test -w @stallforge/privacy-retention && npm run format && npm run lint && npm run ...` | ✅ | ✅ green |
| 06-07-01 | 07 | 6 | SEC-10, MED-01, MED-02, MED-03, MED-05 | T-06-130 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/media && npm run typecheck -w @stallforge/media && npm run test...` | ✅ | ✅ green |
| 06-07-02 | 07 | 6 | SEC-10, MED-01, MED-02, MED-03, MED-05 | T-06-130 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/media && npm run typecheck -w @stallforge/media && npm run lint...` | ✅ | ✅ green |
| 06-07-03 | 07 | 6 | SEC-10, MED-01, MED-02, MED-03, MED-05 | T-06-130 | SSRF deny / PII redact / authz as applicable | smoke | `npm test -w @stallforge/media && npm run typecheck -w @stallforge/media && npm run lint...` | ✅ | ✅ green |
| 06-08-01 | 08 | 3 | COR-21, PRF-08, HKP-01, HKP-02, HKP-04 | T-06-34 | N/A | unit | `node --test test/http/bulk.test.mjs && node tools/check-routes.mjs && npx biome check -...` | ✅ | ✅ green |
| 06-08-02 | 08 | 3 | COR-21, PRF-08, HKP-01, HKP-02, HKP-04 | T-06-34 | N/A | unit | `node --test test/http/cache-headers.test.mjs test/http/response-cache.test.mjs test/htt...` | ✅ | ✅ green |
| 06-08-03 | 08 | 3 | COR-21, PRF-08, HKP-01, HKP-02, HKP-04 | T-06-34 | N/A | smoke | `node --test test/kernel/housekeeping.test.mjs test/kernel/services.test.mjs test/kernel...` | ✅ | ✅ green |
| 06-09-01 | 09 | 4 | RBC-06, MTS-12, MTS-13 | T-06-201 | N/A | unit | `node --test test/http/settings.routes.test.mjs && node tools/check-routes.mjs && node t...` | ✅ | ✅ green |
| 06-09-02 | 09 | 4 | RBC-06, MTS-12, MTS-13 | T-06-201 | N/A | unit | `node --test test/http/tenancy.routes.test.mjs test/http/numbers.routes.test.mjs test/ht...` | ✅ | ✅ green |
| 06-09-03 | 09 | 4 | RBC-06, MTS-12, MTS-13 | T-06-201 | N/A | unit | `node --test test/commands/admin.test.mjs && npx biome check --error-on-warnings src/com...` | ✅ | ✅ green |
| 06-09-04 | 09 | 4 | RBC-06, MTS-12, MTS-13 | T-06-201 | N/A | smoke | `node --test test/rbac/narrowing.test.mjs test/rbac/authorize.test.mjs test/rbac/rbac.te...` | ✅ | ✅ green |
| 06-10-01 | 10 | 1 | Task 1 | T-06-311 | N/A | unit | `node --test packages/runtime/test/host/areas.test.mjs packages/plugin-sdk/test/host-are...` | ✅ | ✅ green |
| 06-10-02 | 10 | 1 | Task 2 | T-06-311 | N/A | unit | `node --test packages/runtime/test/rbac/customer-session.test.mjs packages/runtime/test/...` | ✅ | ✅ green |
| 06-10-03 | 10 | 1 | Task 3 | T-06-311 | N/A | unit | `node --test packages/contracts/test/manifest-customer-policy.test.mjs packages/contract...` | ✅ | ✅ green |
| 06-11-01 | 11 | 2 | Task 1 | T-06-61 | N/A | unit | `npm test -w @stallforge/contracts && npm run surface:check -w @stallforge/contracts && ...` | ✅ | ✅ green |
| 06-11-02 | 11 | 2 | Task 2 | T-06-61 | N/A | unit | `npm test -w @stallforge/customers && npm test -w @stallforge/cart && npm test -w @stall...` | ✅ | ✅ green |
| 06-12-01 | 12 | 5 | CAT-03, CAT-05, PRD-04, PRD-07, SHP-03, SHP-04 | T-06-115 | N/A | unit | `npm test -w @stallforge/catalog && npm run typecheck -w @stallforge/catalog && npm run ...` | ✅ | ✅ green |
| 06-12-02 | 12 | 5 | CAT-03, CAT-05, PRD-04, PRD-07, SHP-03, SHP-04 | T-06-115 | N/A | unit | `npm test -w @stallforge/catalog && npm run lint -w @stallforge/catalog && npm run typec...` | ✅ | ✅ green |
| 06-12-03 | 12 | 5 | CAT-03, CAT-05, PRD-04, PRD-07, SHP-03, SHP-04 | T-06-115 | N/A | smoke | `npm test -w @stallforge/catalog && npm test -w @stallforge/shipping-manual && npm test ...` | ✅ | ✅ green |
| 06-13-01 | 13 | 7 | COR-23, TAX-04, INV-05 | T-06-220 | N/A | unit | `npm run slot-shapes:check -w @stallforge/contracts && npm run surface:check -w @stallfo...` | ✅ | ✅ green |
| 06-13-02 | 13 | 7 | COR-23, TAX-04, INV-05 | T-06-220 | N/A | unit | `node --test plugins/customer-accounts/test/group-sync.test.ts && npm run test -w @stall...` | ✅ | ✅ green |
| 06-13-03 | 13 | 7 | COR-23, TAX-04, INV-05 | T-06-220 | N/A | unit | `node --test packages/contracts/test/event-catalog-cart-stock.test.mjs && node --test pl...` | ✅ | ✅ green |
| 06-14-01 | 14 | 8 | INV-03 | T-06-230 | N/A | unit | `node --test plugins/inventory/test/strategy-slot.test.ts && npm run test -w @stallforge...` | ✅ | ✅ green |
| 06-14-02 | 14 | 8 | INV-03 | T-06-230 | N/A | unit | `node --test plugins/inventory/test/strategy.test.ts && npm run slot-coverage:check && n...` | ✅ | ✅ green |
| 06-14-03 | 14 | 8 | INV-03 | T-06-230 | N/A | unit | `node --test plugins/inventory/test/strategy-slot.test.ts && npm run test -w @stallforge...` | ✅ | ✅ green |
| 06-15-01 | 15 | 5 | NUM-06 | T-06-240 | N/A | unit | `npm test -w @stallforge/contracts && npm run surface:check -w @stallforge/contracts && ...` | ✅ | ✅ green |
| 06-15-02 | 15 | 5 | NUM-06 | T-06-240 | N/A | unit | `npm test -w @stallforge/invoicing && npm run typecheck -w @stallforge/invoicing && npm ...` | ✅ | ✅ green |
| 06-15-03 | 15 | 5 | NUM-06 | T-06-240 | N/A | unit | `npm test -w @stallforge/invoicing && npm run test:import-boundary && npm run test:route...` | ✅ | ✅ green |
| 06-16-01 | 16 | 6 | COR-22, FUL-03 | T-06-250 | N/A | unit | `npm test -w @stallforge/returns && npm run typecheck -w @stallforge/returns && npm run ...` | ✅ | ✅ green |
| 06-16-02 | 16 | 6 | COR-22, FUL-03 | T-06-250 | N/A | unit | `npm test -w @stallforge/returns && npm run typecheck -w @stallforge/returns && npm run ...` | ✅ | ✅ green |
| 06-16-03 | 16 | 6 | COR-22, FUL-03 | T-06-250 | N/A | unit | `npm test -w @stallforge/returns && npm run test:import-boundary && npm run test:route-p...` | ✅ | ✅ green |
| 06-17-01 | 17 | 5 | COR-15 | T-06-190 | N/A | unit | `npm test -w @stallforge/email-resend && npm run typecheck -w @stallforge/email-resend` | ✅ | ✅ green |
| 06-17-02 | 17 | 5 | COR-15 | T-06-190 | N/A | unit | `npm test -w @stallforge/email-resend && npm run typecheck -w @stallforge/email-resend` | ✅ | ✅ green |
| 06-17-03 | 17 | 5 | COR-15 | T-06-190 | N/A | unit | `npm test -w @stallforge/email-resend && npm run typecheck -w @stallforge/email-resend &...` | ✅ | ✅ green |
| 06-18-01 | 18 | 1 | Task 1 | T-06-320 | N/A | unit | `node --test packages/contracts/test/blocked-address.test.mjs packages/contracts/test/ma...` | ✅ | ✅ green |
| 06-18-02 | 18 | 1 | Task 2 | T-06-320 | N/A | unit | `node --test packages/runtime/test/host/network.test.mjs packages/runtime/test/host/pinn...` | ✅ | ✅ green |
| 06-19-01 | 19 | 1 | Task 1 | T-06-323 | N/A | integration | `node --test packages/runtime/test/host/dispatch.test.mjs packages/runtime/test/host/cha...` | ✅ | ✅ green |
| 06-19-02 | 19 | 1 | Task 2 | T-06-323 | N/A | integration | `node --test packages/runtime/test/host/network-secret-headers.test.mjs packages/runtime...` | ✅ | ✅ green |
| 06-19-03 | 19 | 1 | Task 3 (OPTIONAL, deferrable) | T-06-323 | N/A | unit | `node --test packages/plugin-sdk/test/scan.test.mjs packages/plugin-sdk/test/scan-profil...` | ⏭️ deferred | ⏭️ skip |
| 06-20-01 | 20 | 1 | Task 1 | T-06-260 | N/A | unit | `node --test plugins/inventory/test/restock.test.ts && npm run test -w @stallforge/inven...` | ✅ | ✅ green |
| 06-20-02 | 20 | 1 | Task 2 | T-06-260 | N/A | unit | `node --test plugins/inventory/test/restock.test.ts && npm run test -w @stallforge/inven...` | ✅ | ✅ green |
| 06-21-01 | 21 | 3 | Task 1 | T-06-300 | N/A | unit | `npm test -w @stallforge/orders && npm run test:import-boundary` | ✅ | ✅ green |
| 06-21-02 | 21 | 3 | Task 2 | T-06-300 | N/A | unit | `npm test -w @stallforge/orders && npm test -w @stallforge/inventory` | ✅ | ✅ green |
| 06-21-03 | 21 | 3 | Task 3 | T-06-300 | N/A | smoke | `npm test -w @stallforge/orders && node --test packages/runtime/test/loader/plugin-upgra...` | ✅ | ✅ green |
| 06-22-01 | 22 | 6 | CUS-06, CUS-07 | T-06-280 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/customer-accounts && npm run typecheck -w @stallforge/customer-...` | ✅ | ✅ green |
| 06-22-02 | 22 | 6 | CUS-06, CUS-07 | T-06-280 | SSRF deny / PII redact / authz as applicable | unit | `npm test -w @stallforge/customer-accounts && npm run typecheck -w @stallforge/customer-...` | ✅ | ✅ green |
| 06-22-03 | 22 | 6 | CUS-06, CUS-07 | T-06-280 | SSRF deny / PII redact / authz as applicable | smoke | `npm test -w @stallforge/customer-accounts && npm run lint -w @stallforge/customer-accou...` | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky · ⏭️ skip (owner-deferred)*

### Requirement coverage (phase requirements from plans/summaries)

| Requirement | Primary automated command | Evidence |
|-------------|---------------------------|----------|
| PRM-01..05 / COR-16 | `npm test -w @stallforge/promotions` (+ race test) | Audit run 2026-12-08 green |
| WHK-01..09 / COR-19 | `npm test -w @stallforge/outbound-webhooks`; host network + contracts blocked-address | Audit run 2026-12-08 green |
| CUS-01..05 / COR-24 | `npm test -w @stallforge/customer-accounts` | Audit run 2026-12-08 green |
| CUS-06..07 | `npm test -w @stallforge/customer-accounts` (export/erasure/groups) | Audit run 2026-12-08 green |
| FUL-01..02 / ORD-07..11 / COR-13 | `npm test -w @stallforge/fulfillment-records` | Audit run 2026-12-08 green |
| FUL-03 / COR-22 | `npm test -w @stallforge/returns` | Audit run 2026-12-08 green |
| NTF-01..06 / HKP-03 | `npm test -w @stallforge/notification-templates` (redact job) | Audit run 2026-12-08 green |
| COR-15 | `npm test -w @stallforge/email-resend` | Audit run 2026-12-08 green |
| COR-18 / CDM-12 / CUR-01..02 | `npm test -w @stallforge/exchange-rate-manual` + translations | Audit run 2026-12-08 green |
| RET-01..06 / LEG-01 | `npm test -w @stallforge/privacy-retention` | Audit run 2026-12-08 green |
| SEC-10 / MED-01..05 | `npm test -w @stallforge/media` | Audit run 2026-12-08 green |
| COR-21 / PRF-08 / HKP-01,02,04 | runtime bulk / cache-headers / housekeeping tests | Audit run 2026-12-08 green |
| RBC-06 / MTS-12..13 / NUM-06 | runtime settings/tenancy/admin/narrowing; `@stallforge/invoicing` | Audit run 2026-12-08 green |
| CAT-03,05 / PRD-04,07 / SHP-03..04 | `npm test -w @stallforge/catalog` (+ shipping-manual) | Audit run 2026-12-08 green |
| COR-23 / TAX-04 / INV-05 | cart tax-context + inventory lowstock tests | Audit run 2026-12-08 green |
| INV-03 | `node --test plugins/inventory/test/strategy*.test.ts` | Audit run 2026-12-08 green |
| Host egress / secrets / channels | blocked-address; network; dispatch; channel-routing; secret-headers | Audit run 2026-12-08 green |

---

## Wave 0 Requirements

Research listed Wave 0 stubs for promotions, webhooks, customers, notifications, fulfillment, housekeeping redaction, media, and cache headers. **All filled during execution** — existing infrastructure covers phase requirements. No remaining Wave 0 stubs.

- [x] Promotions unit + concurrent redemption race
- [x] Outbound webhook SSRF / IPv4-mapped / DNS-rebinding coverage (plugin URL classifier + host network guard + contracts `isBlockedAddress`)
- [x] Customer accounts / erasure / groups
- [x] Notification templates + always-escape + outbox redaction job (HKP-03)
- [x] Fulfillment records + returns
- [x] Batch route, cache headers, housekeeping retention
- [x] Media uploads / variants
- [x] Inventory allocation strategy slot + restock

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Mail-transport scan profile (RFC 0014) | (none claimed) | Owner deferred Task 3 of plan 06-19; nothing built | Do not test until a follow-up plan lands RFC 0014 |
| PostgreSQL-backed outbound-webhooks egress e2e | WHK-04 (e2e depth) | `outbound-webhooks-egress.e2e.test.mjs` skips without `PG_PLUGIN_BUNDLE` | Unit/integration SSRF suites already green; optional: set bundle and re-run e2e |
| `database-postgres` image pin refresh | ops | Deferred item: bundle hash vs `image-plugins.json` | Follow-up pin refresh outside this phase |
| Race/e2e fixtures pinning `orders` `^0.1.0` | ops | Deferred item: fixtures need `^0.2.0` before `test:e2e` / `test:races` with orders 0.2.0 | Update fixture ranges in a dedicated change |

---

## Validation Audit

| Field | Value |
|-------|-------|
| Gaps found | 1 optional deferred task + 3 environment/ops caveats |
| Required-task gaps | 0 |
| Resolved by new tests | 0 (coverage already present and green) |
| Escalated | 0 |
| Tasks mapped | 66 (65 green, 1 owner-deferred skip) |
| Audit date | 2026-12-08 |

### Audit evidence (sampled)

Re-ran on `stallforge-monorepo` `active-dev`: all Phase 6 plugin workspaces (`promotions`, `outbound-webhooks`, `customer-accounts`, `fulfillment-records`, `notification-templates`, `exchange-rate-manual`, `translations`, `privacy-retention`, `media`, `catalog`, `inventory`, `invoicing`, `returns`, `email-resend`, `cart`, `customers`, `orders`) — **fail 0**. Runtime adversarial suites (bulk, cache-headers, housekeeping, settings, tenancy, admin, narrowing, host areas, customer-session, blocked-address, network, dispatch/channel-routing, secret-headers, inventory strategy/restock, promotions race) — **fail 0**. Webhook PG e2e — **skipped** (no `PG_PLUGIN_BUNDLE`).

---

## Validation Sign-Off

- [x] All required tasks have `<automated>` verify
- [x] Sampling continuity: no 3 consecutive required tasks without automated verify
- [x] Wave 0 covers all MISSING research stubs (filled in execution)
- [x] No watch-mode flags
- [x] Feedback latency under 60s for quick runs
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-08 (Nyquist audit, YOLO/auto)
