---
phase: 06-remaining-core-plugins-3b
plan: 11
subsystem: customers
tags: [customers, contracts, rfc-0013, privacy, erasure, events, services, schema-upgrade]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: customers 0.1.0 schema and routes, cart and orders dependencies on customers
  - phase: 06-remaining-core-plugins-3b
    provides: cart 0.2.0 baseline (06-00)
provides:
  - "Accepted RFC 0013 and four experimental strict event catalog schemas (privacy.erasure_requested, privacy.erasure_completed, customer.deletion_requested, order.shipped)"
  - "customers 0.2.0 manifest, additive nullable columns, erasure subscriber (privacy.erasure_requested -> privacy.erasure_completed), and 8 safe-view internal services"
  - "cart and orders dependency ranges updated to customers ^0.2.0 with synchronized lockfile"
  - "Frozen customers 0.1.0 table fixture and additive SQL schema-upgrade test in packages/runtime/test/loader/plugin-upgrade.test.mjs"
  - "Service usage and erasure subscriber documentation in docs/plugins/customers.md"
affects: [06-02, 06-06, 06-21, 06-22, customer-accounts, privacy, orders]

actuals:
  tokens: 19009
  tasks: 2
  commits: 5
  plan_head_before: d9409d3958fde77669ed749dc1468fef08f0ce97
  plan_head_after: 4b379ec7a75c42326aef6baf7186fdcfe3465cd3

tech-stack:
  added: []
  patterns:
    - "Customer and address service layer returning CustomerView and AddressView projections with no bound HTTP routes"
    - "Version-guarded batch anonymization shared between privacy.erasure_requested subscriber and anonymize_customer service"
    - "Additive schema upgrade harness testing frozen prior manifest declarations against current plugin.json"

key-files:
  created:
    - stallforge-monorepo/packages/contracts/rfc/0013-privacy-erasure-events.md
    - stallforge-monorepo/packages/contracts/test/event-catalog-privacy.test.mjs
    - stallforge-monorepo/packages/runtime/test/fixtures/plugin-upgrade/customers-0.1.0.json
    - stallforge-monorepo/packages/runtime/test/loader/plugin-upgrade.test.mjs
    - stallforge-monorepo/plugins/customers/src/common.ts
    - stallforge-monorepo/plugins/customers/src/erasure.ts
    - stallforge-monorepo/plugins/customers/src/services.ts
    - stallforge-monorepo/plugins/customers/test/erasure.test.ts
    - stallforge-monorepo/plugins/customers/test/services.test.ts
  modified:
    - stallforge-monorepo/packages/contracts/event-catalog.json
    - stallforge-monorepo/packages/contracts/public-surface.json
    - stallforge-monorepo/packages/contracts/CHANGELOG.md
    - stallforge-monorepo/plugins/customers/plugin.json
    - stallforge-monorepo/plugins/customers/package.json
    - stallforge-monorepo/plugins/customers/src/index.ts
    - stallforge-monorepo/plugins/cart/plugin.json
    - stallforge-monorepo/plugins/orders/plugin.json
    - stallforge-monorepo/docs/plugins/customers.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Accepted RFC 0013 documenting privacy.erasure_requested, privacy.erasure_completed, customer.deletion_requested, and non-PII order.shipped with SHA-256 email_hash classified as pseudonymous personal data"
  - "Shared idempotent anonymizeCustomerRows helper used by both the privacy.erasure_requested subscriber and the anonymize_customer service"
  - "updateCustomerService skips data.update on an empty validated patch after verifying customer presence and non-anonymized status because data-api requires minProperties: 1"
  - "Image plugins allow-list unchanged: @stallforge/database-postgres bundle hash remained ce662c5d935699531a14092051fe16ee050d9155eccdf146001a2431adcb3ed5"

patterns-established:
  - "Services-only cross-plugin boundary: internal services never share handler names with HTTP routes and return safe projections rather than raw storage rows"
  - "Plugin manifest upgrade fixture and SQLite row-preservation test under packages/runtime/test/fixtures/plugin-upgrade and packages/runtime/test/loader/plugin-upgrade.test.mjs"

requirements-completed: []

coverage:
  - id: D1
    description: "Accepted RFC 0013 and strict experimental event catalog schemas for privacy.erasure_requested, privacy.erasure_completed, customer.deletion_requested, and order.shipped"
    verification:
      - kind: unit
        ref: "packages/contracts/test/event-catalog-privacy.test.mjs#privacy.erasure_requested accepts valid payloads and validates email_hash"
        status: pass
      - kind: unit
        ref: "packages/contracts/test/event-catalog-privacy.test.mjs#privacy.erasure_completed accepts valid payloads and enforces manifest plugin name"
        status: pass
      - kind: unit
        ref: "packages/contracts/test/event-catalog-privacy.test.mjs#customer.deletion_requested accepts valid payloads and validates requested_at and email_hash"
        status: pass
      - kind: unit
        ref: "packages/contracts/test/event-catalog-privacy.test.mjs#order.shipped accepts order_id alone or full tracking fields and rejects empty or extra fields"
        status: pass
    human_judgment: false
  - id: D2
    description: "customers subscribes to privacy.erasure_requested, anonymizes customer and addresses idempotently in a batch, and emits privacy.erasure_completed with plugin customers"
    verification:
      - kind: unit
        ref: "plugins/customers/test/erasure.test.ts#privacy.erasure_requested anonymizes customer and addresses and emits privacy.erasure_completed"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/erasure.test.ts#repeat privacy.erasure_requested is idempotent and emits a second completion"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/erasure.test.ts#privacy.erasure_requested for an unknown customer id still emits completion"
        status: pass
    human_judgment: false
  - id: D3
    description: "customers 0.2.0 exposes 8 safe-view internal services with no bound HTTP routes and keeps validate_address and match_email intact"
    verification:
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#create_customer stores lowercased email, defaults active, returns safe view, and rejects duplicates"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#create_customer rejects unknown keys, malformed email, and over-long names with bad_input"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#get_customer returns safe view and throws not_found for unknown or anonymized customer"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#find_by_email matches case-insensitively, returns null for unknown/malformed, and skips anonymized"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#update_customer updates allowed fields, clears email_verified_at on email change unless set, and rejects status"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#save_address, list_addresses, and delete_address enforce validation, ownership, single default, and 50-address limit"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#anonymize_customer anonymizes once and reports replayed true on repeat"
        status: pass
      - kind: unit
        ref: "plugins/customers/test/services.test.ts#no manifest route handler is also a service handler"
        status: pass
    human_judgment: false
  - id: D4
    description: "customers 0.2.0 loads cleanly with cart and orders (^0.2.0) and upgrades from 0.1.0 with additive-only SQL preserving legacy rows"
    verification:
      - kind: integration
        ref: "packages/runtime/test/loader/plugin-upgrade.test.mjs#customers upgrades from 0.1.0 with additive steps and keeps legacy rows intact"
        status: pass
      - kind: unit
        ref: "npm test -w @stallforge/cart && npm test -w @stallforge/orders"
        status: pass
    human_judgment: false
  - id: D5
    description: "Service usage and erasure subscription documented in docs/plugins/customers.md without plan/requirement identifiers"
    verification:
      - kind: other
        ref: "npm run docs:check && npm run docs:build && npm run plan-ids:check"
        status: pass
    human_judgment: false

duration: 30min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 11: Customers 0.2.0 Services and Privacy Event Catalog Summary

**Accepted RFC 0013 adding the privacy erasure and `order.shipped` events to `@stallforge/contracts`, and shipped `@stallforge/customers@0.2.0` with idempotent event-driven anonymization, eight safe-view internal services, dependent range bumps in `cart` and `orders`, and an additive SQLite schema-upgrade test.**

## Performance

- **Duration:** ~30 min
- **Started:** 2026-12-07T14:48:00Z
- **Completed:** 2026-12-07T15:18:02Z
- **Tasks:** 2 of 2
- **Files modified:** 19 (9 created, 10 modified)

## Accomplishments

- Added `packages/contracts/rfc/0013-privacy-erasure-events.md` (`Status: accepted`), registered `privacy.erasure_requested`, `privacy.erasure_completed`, `customer.deletion_requested`, and `order.shipped` in `packages/contracts/event-catalog.json` with strict schemas and `email_hash` bounds, updated `CHANGELOG.md`, and regenerated `public-surface.json`.
- Extracted shared validation/data helpers in `plugins/customers/src/common.ts` and idempotent batch anonymization in `plugins/customers/src/erasure.ts`; added additive nullable columns (`email_verified_at`, `marketing_opt_in`, `deleted_at`, `anonymized_at`, `addresses.is_default`) and subscribed `customers` to `privacy.erasure_requested`.
- Bumped `@stallforge/customers` to `0.2.0`, added `plugins/customers/src/services.ts` exposing eight internal services (`create_customer`, `get_customer`, `find_by_email`, `update_customer`, `list_addresses`, `save_address`, `delete_address`, `anonymize_customer`) that return safe views only and share no handlers with HTTP routes, updated `cart` and `orders` dependency ranges to `^0.2.0`, updated `package-lock.json` (`1 insertion, 1 deletion`), documented the contract in `docs/plugins/customers.md`, and added `packages/runtime/test/loader/plugin-upgrade.test.mjs` against a frozen `0.1.0` fixture.

## Task Commits

Each logical unit was committed cleanly with DCO sign-off and SSH signature on `active-dev`:

1. **Task 1 (pre-change baseline): freeze customers 0.1.0 table fixture** — `ce911b1` (`test(runtime): freeze customers 0.1.0 table fixture`)
2. **Task 1 (contracts): RFC 0013 and four event catalog schemas** — `9077128` (`feat(contracts): add erasure events and order.shipped to catalog`)
3. **Task 1 (customers): erasure subscriber and additive columns** — `4c070f4` (`feat(customers): anonymize on erasure request`)
4. **Task 2 (customers/dependents/docs): 0.2.0 services, dependency range bumps, and docs** — `d38cd18` (`feat(customers): add customer and address plugin services`)
5. **Task 2 (runtime): additive schema-upgrade test** — `4b379ec` (`test(runtime): verify additive plugin manifest upgrades`)

## Files Created/Modified

- `stallforge-monorepo/packages/contracts/rfc/0013-privacy-erasure-events.md` — Accepted RFC defining the three erasure events and non-PII `order.shipped` contract.
- `stallforge-monorepo/packages/contracts/event-catalog.json` — Added strict experimental schemas for `privacy.erasure_requested`, `privacy.erasure_completed`, `customer.deletion_requested`, and `order.shipped`.
- `stallforge-monorepo/packages/contracts/public-surface.json` — Regenerated via `npm run surface:write -w @stallforge/contracts`.
- `stallforge-monorepo/packages/contracts/CHANGELOG.md` — Documented new catalog events and migration guidance under `## Unreleased`.
- `stallforge-monorepo/packages/contracts/test/event-catalog-privacy.test.mjs` — 4 schema validation tests for the new catalog events.
- `stallforge-monorepo/packages/runtime/test/fixtures/plugin-upgrade/customers-0.1.0.json` — Frozen `0.1.0` customers table declaration without `version`.
- `stallforge-monorepo/packages/runtime/test/loader/plugin-upgrade.test.mjs` — Verifies additive-only SQL migration and legacy row preservation from `0.1.0` to current manifest.
- `stallforge-monorepo/plugins/customers/src/common.ts` — Shared row types, input guards, pagination, and data error mapping.
- `stallforge-monorepo/plugins/customers/src/erasure.ts` — Idempotent `anonymizeCustomerRows` batch anonymization helper.
- `stallforge-monorepo/plugins/customers/src/services.ts` — Eight safe-view service handlers with ownership, default-address atomicity, 50-address limit, and empty-patch short-circuit.
- `stallforge-monorepo/plugins/customers/src/index.ts` — Registered `privacy.erasure_requested` listener in `activate` and exported service handlers.
- `stallforge-monorepo/plugins/customers/plugin.json` — Version `0.2.0`, `events:emit`/`events:subscribe`, additive nullable columns, and 8 new services.
- `stallforge-monorepo/plugins/customers/package.json` & `stallforge-monorepo/package-lock.json` — Bumped `@stallforge/customers` to `0.2.0`.
- `stallforge-monorepo/plugins/customers/test/erasure.test.ts` — 3 event-driven anonymization tests.
- `stallforge-monorepo/plugins/customers/test/services.test.ts` — 8 unit and manifest-boundary tests.
- `stallforge-monorepo/plugins/cart/plugin.json` & `stallforge-monorepo/plugins/orders/plugin.json` — Updated `customers` dependency range from `^0.1.0` to `^0.2.0`.
- `stallforge-monorepo/docs/plugins/customers.md` — Added `Use Customer Services From Other Plugins` section.

## Decisions Made

- Accepted RFC 0013 per owner approval recorded in `06-11-PLAN.md`, with SHA-256 `email_hash` explicitly marked optional and pseudonymous personal data.
- Reused `anonymizeCustomerRows` in both `onErasureRequested` and `anonymizeCustomerService` so manual service anonymization and event-driven erasure follow identical invariants.
- Checked `npm run build -w @stallforge/database-postgres`: SHA-256 hash remained `ce662c5d935699531a14092051fe16ee050d9155eccdf146001a2431adcb3ed5`, matching `packages/runtime/image-plugins.json`, so no image re-pin commit was required.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Handle empty validated patch in `update_customer` before calling `data.update`**
- **Found during:** Task 2 (`plugins/customers/src/services.ts`)
- **Issue:** `data-api.schema.json` requires `minProperties: 1` on `data.update` `patch`; an empty patch `{}` would fail schema validation instead of acting as a no-op update.
- **Fix:** After verifying the customer exists and is not anonymized, `updateCustomerService` returns `{ customer: toCustomerView(existing) }` without issuing a redundant `data.update`.
- **Files modified:** `stallforge-monorepo/plugins/customers/src/services.ts`
- **Verification:** Covered by `@stallforge/customers` unit tests and `typecheck`.
- **Committed in:** `d38cd18`

**2. [Rule 3 - Blocking] Typed `emitExternal` invocation in `erasure.test.ts` without type assertions**
- **Found during:** Task 1 (`plugins/customers/test/erasure.test.ts`)
- **Issue:** `TestkitHost` in `packages/plugin-sdk/types/conformance.d.ts` omits `emitExternal` even though `testkit-adapter.mjs` exposes it at runtime.
- **Fix:** Added a strict runtime narrowing helper via `Reflect.get(host, 'emitExternal')` inside `plugins/customers/test/erasure.test.ts` so `tsc` passes cleanly without modifying SDK types out of scope.
- **Files modified:** `stallforge-monorepo/plugins/customers/test/erasure.test.ts`
- **Verification:** `npm run typecheck` and `npm test -w @stallforge/customers` pass cleanly.
- **Committed in:** `4c070f4`

**3. [Note - Plan fact correction]**
- `plugins/customers/test/` originally held 10 tests (not 14 as noted in `06-11-PLAN.md` Task 1); after adding 3 erasure tests and 8 service tests, `@stallforge/customers` now runs 21/21 passing tests.

## Verification Results

- `npm test -w @stallforge/contracts && npm run surface:check -w @stallforge/contracts`: **PASS** (359/359 tests, surface check clean).
- `npm test -w @stallforge/customers`: **PASS** (21/21 tests: 10 baseline + 3 erasure + 8 service/manifest tests).
- `npm test -w @stallforge/cart`: **PASS** (64/64 tests).
- `npm test -w @stallforge/orders`: **PASS** (221/221 tests).
- `node --test packages/runtime/test/loader/plugin-upgrade.test.mjs`: **PASS** (1/1 additive migration and legacy row preservation test).
- `npm test` (full monorepo workspace suite): **PASS** (exit 0; `@stallforge/runtime` 844 passed, 0 failed, 160 PostgreSQL-bundle-gated tests marked `# not run: PG_PLUGIN_BUNDLE is not set or the file is missing`).
- `npm run format && npm run lint && npm run typecheck && npm run build --workspaces --if-present`: **PASS** (1166 files clean, `@stallforge/database-postgres` built with unchanged sha256 `ce662c5d935699531a14092051fe16ee050d9155eccdf146001a2431adcb3ed5`, `@stallforge/docs` built cleanly).
- `npm run docs:check && npm run docs:build && npm run plan-ids:check && npm run brand:check && npm run test:import-boundary && npm run test:route-policy`: **PASS** (139 routes checked, 13/13 route tests pass).
- `npm run ci:local`: **12 PASS, 1 FAIL (transient network error)** — `actionlint`, `zizmor`, `biome`, `sweep:preflight`, `act:lint`, `act:typecheck`, `act:unit`, `act:contract`, `act:import-boundary`, `act:conformance-sqlite`, `act:conformance-pg18`, and `sweep:leak-check` all passed; `act:route-policy` failed once in `npm ci --ignore-scripts` with `ETIMEDOUT` (`errno -110`), then immediately **PASSED** on direct retry (`act pull_request -W .github/workflows/ci.yml -j route-policy`, exit 0).
- `npm run test:e2e`: **NOT RUN** (requires an external PostgreSQL database per plan verification step 5).

## Issues Encountered

- Commit body line length exceeded 100 characters on the initial Task 2 commit attempt (`commitlint` rejected it); wrapped the commit message body cleanly and recommitted as `d38cd18`.
- `act:route-policy` inside `npm run ci:local` hit a transient `ETIMEDOUT` during `npm ci --ignore-scripts`; re-running `act pull_request -W .github/workflows/ci.yml -j route-policy` succeeded cleanly on the same commit.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `06-02` / `06-22` (customer-accounts) and `06-06` (privacy) can consume `customers ^0.2.0` services and RFC 0013 erasure events immediately.
- `06-21` (orders) can add `orders` to `UPGRADE_PLUGINS` in `packages/runtime/test/loader/plugin-upgrade.test.mjs`, add its own `privacy.erasure_requested` subscriber, and emit `order.shipped` using the strict catalog entry added here.

## Self-Check: PASSED

- All 19 created/modified monorepo files verified present on disk.
- All 5 commits (`ce911b1`, `9077128`, `4c070f4`, `d38cd18`, `4b379ec`) verified ancestors of `HEAD` (`4b379ec7a75c42326aef6baf7186fdcfe3465cd3`) on `active-dev` and pushed to `origin/active-dev`.
