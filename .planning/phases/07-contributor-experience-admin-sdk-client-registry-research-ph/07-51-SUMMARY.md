---
phase: 07-contributor-experience-admin-sdk-client-registry-research-ph
plan: 51
subsystem: api
tags: [checkout, consent, terms, orders, storefront]

requires:
  - phase: 07-contributor-experience-admin-sdk-client-registry-research-ph
    provides: storefront contract design record from 07-50 (RFC 0030)
provides:
  - Optional storefront checkout consent object validated against orders settings
  - Consent columns on checkout_attempts and orders
  - Public GET /store/checkout/policy route with five-field allow-list
  - Docs section and minor changeset for @stallforge/orders
affects:
  - 07-54 storefront OpenAPI route tables
  - 07-57 starter storefront checkout page (LEG-02 claim)

actuals:
  tokens: 25559
  tasks: 2
  commits: 1

plan_head_before: d79a999f718f850953040d390b3de581670a051c
plan_head_after: f2c33cad4571a8bd89cefb3e0790198df4bec2f6

tech-stack:
  added: []
  patterns:
    - resolveConsent skips re-validation when the Idempotency-Key already has an attempt
    - Staff handleCheckout default { consent: false } keeps consent key refused

key-files:
  created:
    - stallforge-monorepo/plugins/orders/src/consent.ts
    - stallforge-monorepo/plugins/orders/policy-fields.json
    - stallforge-monorepo/plugins/orders/test/consent.test.ts
    - stallforge-monorepo/.changeset/orders-checkout-consent.md
  modified:
    - stallforge-monorepo/plugins/orders/plugin.json
    - stallforge-monorepo/plugins/orders/src/checkout.ts
    - stallforge-monorepo/plugins/orders/src/attempt.ts
    - stallforge-monorepo/plugins/orders/src/index.ts
    - stallforge-monorepo/plugins/orders/test/support/stub-ctx.ts
    - stallforge-monorepo/docs/plugins/orders.md

key-decisions:
  - "Q-12 default: consent { terms: { accepted, policy_version }, marketing? }"
  - "Policy version, URLs and marketing switch come from orders plugin settings"
  - "Order row is system of record; privacy ledger is not written"
  - "Retry with same attempt key keeps first consent and does not re-validate policy"

patterns-established:
  - "Storefront-only consent option on handleCheckout; staff route unchanged"
  - "Public policy route uses policy-fields.json allow-list without cache block"

requirements-completed: []

coverage:
  - id: D1
    description: Consent parser refuses missing, false, stale, and unoffered marketing with exact reasons; stores record when valid
    verification:
      - kind: unit
        ref: plugins/orders/test/consent.test.ts#parseConsent
        status: pass
    human_judgment: false
  - id: D2
    description: Storefront start stores consent on attempt and order; refusal when required; retry keeps first consent; staff refuses consent key
    verification:
      - kind: integration
        ref: plugins/orders/test/consent.test.ts#storefront routes
        status: pass
      - kind: unit
        ref: npm test -w @stallforge/orders
        status: pass
    human_judgment: false
  - id: D3
    description: Public policy route, docs section, changeset, route allow-list check
    verification:
      - kind: other
        ref: npm run check:routes -w @stallforge/runtime
        status: pass
      - kind: other
        ref: npm run docs:check && npm run plan-ids:check && npm run brand:check
        status: pass
    human_judgment: false

duration: 12min
completed: 2026-12-08
status: complete
---

# Phase 07 Plan 51: Checkout consent (server half) Summary

Storefront checkout can require and record terms acceptance against orders plugin settings, with consent copied from the attempt to the order and a public policy route for the storefront.

## Performance

- **Duration:** 12 min
- **Tasks:** 2
- **Files:** 10
- **Monorepo commit:** `f2c33cad4571a8bd89cefb3e0790198df4bec2f6`

## Accomplishments

- Added `parseConsent` / `readPolicy` / `resolveConsent` in the orders plugin
- Four settings (`policy_version`, `terms_url`, `privacy_url`, `marketing_consent_enabled`) and six nullable consent columns
- Wired storefront start and checkout; staff `POST /checkout` unchanged
- Public `GET /store/checkout/policy` with `policy-fields.json`
- Docs section "Take Consent at Checkout" and minor changeset

## Verification

| Check | Result |
| --- | --- |
| `node --test plugins/orders/test/consent.test.ts` | pass (12) |
| `npm test -w @stallforge/orders` | pass (261) |
| `npm run typecheck -w @stallforge/orders` | pass |
| `npm run lint -w @stallforge/orders` | pass |
| `npm run check:routes -w @stallforge/runtime` | pass |
| `npm run docs:check` | pass |
| `npm run plan-ids:check` / `brand:check` | pass |
| `npm run test:e2e -w @stallforge/runtime` (Postgres checkout) | NOT RUN (`PG_PLUGIN_BUNDLE` unset) |

## Threat mitigations

- T-07-64: server compares policy version; consent stored on attempt and order; tests cover missing/false/stale
- T-07-65: closed key lists and marketing boolean check
- T-07-66: public answer allow-list and public checkout projection exclude consent columns
- T-07-SC: no new dependency

## Next

Plan 07-52 (catalog price and availability) and later 07-57 for the storefront checkbox UI that claims LEG-02.
