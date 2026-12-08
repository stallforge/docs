---
phase: 06-remaining-core-plugins-3b
plan: 21
subsystem: orders
tags: [orders, services, privacy, erasure, cancel, restock, upgrades, plugins]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: "customers 0.2.0 services (get_customer, validate_address) and inventory 0.1.1 restock service"
provides:
  - "@stallforge/orders@0.2.0 manifest and package metadata with additive email_normalized, email_hash, discount_total, and discount_code columns plus customer_id/email_normalized/email_hash indexes"
  - "Twelve allow-listed, route-isolated order services in plugins/orders/src/services.ts (list_by_customer, get_order_for_customer, claim_guest_orders, update_order_contact, refund_order, cancel_order, get_order_for_staff, list_order_changes, get_order_notification_view, set_fulfillment_state, get_order_document_view, set_return_state)"
  - "Email normalization/SHA-256 helpers in plugins/orders/src/email.ts and backfillEmailNormalized job plus onErasureRequested subscriber in plugins/orders/src/privacy.ts"
  - "Frozen 0.1.0 table fixture (packages/runtime/test/fixtures/plugin-upgrade/orders-0.1.0.json) and additive upgrade test case in plugin-upgrade.test.mjs"
  - "Updated orders plugin documentation in docs/plugins/orders.md"
affects: [06-10, 06-12, 06-15, 06-16, 06-17, orders, customers, returns, invoicing]

actuals:
  tokens: 108442
  tasks: 3
  commits: 4
  plan_head_before: 67cd54ac127696d1ceaa1a659587e93c84222bb9
  plan_head_after: 5cb99ae2251f6afd20f3c76d8557ca4784f011e5

tech-stack:
  added: []
  patterns:
    - "Every post-placement write to orders flows through applyOrderChange with field-name-only order_changes summaries (never storing personal values)"
    - "cancel_order settles payment (refund captured or void uncaptured authorizations) and releases/restocks inventory (cancel:<order_id>:<line_id> or :<location_id> when split across locations, skipping backorder lines) before marking the order canceled"
    - "Empty strings ('') in email_normalized and email_hash act as a non-null sentinel for rows without email or anonymized rows so the null-filtered backfill job never reselects them"

key-files:
  created:
    - stallforge-monorepo/packages/runtime/test/fixtures/plugin-upgrade/orders-0.1.0.json
    - stallforge-monorepo/plugins/orders/src/email.ts
    - stallforge-monorepo/plugins/orders/src/services.ts
    - stallforge-monorepo/plugins/orders/src/privacy.ts
    - stallforge-monorepo/plugins/orders/test/services.test.ts
    - stallforge-monorepo/plugins/orders/test/cross-plugin.test.ts
    - stallforge-monorepo/plugins/orders/test/privacy.test.ts
  modified:
    - stallforge-monorepo/packages/runtime/test/loader/plugin-upgrade.test.mjs
    - stallforge-monorepo/plugins/orders/plugin.json
    - stallforge-monorepo/plugins/orders/package.json
    - stallforge-monorepo/plugins/orders/src/attempt.ts
    - stallforge-monorepo/plugins/orders/src/draft.ts
    - stallforge-monorepo/plugins/orders/src/payments.ts
    - stallforge-monorepo/plugins/orders/src/transitions.ts
    - stallforge-monorepo/plugins/orders/src/index.ts
    - stallforge-monorepo/plugins/orders/test/attempt.test.ts
    - stallforge-monorepo/plugins/orders/test/draft.test.ts
    - stallforge-monorepo/plugins/orders/test/support/memory-sdk.ts
    - stallforge-monorepo/docs/plugins/orders.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "None - implemented per the accepted plan decisions (additive 0.2.0 schema, twelve route-isolated services, cancel-before-transition restock with location suffix when split, null discount_total read as '0', and event-driven erasure with hash matching)"

patterns-established:
  - "Shared applyDimensionTransition helper unifies POST /orders/:id/transition and set_fulfillment_state so on_fulfillment capture handling cannot drift"

requirements-completed: []

coverage:
  - id: D1
    description: "Orders 0.2.0 manifest declares additive nullable columns (email_normalized, email_hash, discount_total, discount_code), indexes, and upgrade test proves 0.1.0 data survival"
    verification:
      - kind: integration
        ref: "packages/runtime/test/loader/plugin-upgrade.test.mjs#orders upgrades from 0.1.0 with additive steps and keeps legacy rows intact"
        status: pass
      - kind: unit
        ref: "plugins/orders/test/attempt.test.ts#stores email_normalized, email_hash and discount columns on checkout, and empties when absent"
        status: pass
      - kind: unit
        ref: "plugins/orders/test/draft.test.ts#stores email_normalized, email_hash and discount columns, and empties when email is absent"
        status: pass
    human_judgment: false
  - id: D2
    description: "Twelve allow-listed, route-isolated order services (customer views, claim, contact edit, refund, cancel with restock, staff/notification/document views, fulfillment/return transitions) pass unit and cross-plugin tests"
    verification:
      - kind: unit
        ref: "plugins/orders/test/services.test.ts"
        status: pass
      - kind: integration
        ref: "plugins/orders/test/cross-plugin.test.ts#claims guest order after customer email verification and restocks once when canceling a paid order"
        status: pass
    human_judgment: false
  - id: D3
    description: "backfill_email_normalized job and privacy.erasure_requested subscriber anonymize customer and hash-matched guest orders idempotently and emit privacy.erasure_completed"
    verification:
      - kind: unit
        ref: "plugins/orders/test/privacy.test.ts"
        status: pass
      - kind: integration
        ref: "plugins/orders/test/cross-plugin.test.ts#erasure event anonymizes customer orders and matching guest orders via host event bus"
        status: pass
    human_judgment: false
  - id: D4
    description: "Orders plugin documentation covers all twelve services and erasure behavior without plan/decision identifiers"
    verification:
      - kind: other
        ref: "npm run docs:check && npm run docs:build && npm run plan-ids:check && npm run brand:check"
        status: pass
    human_judgment: false

duration: 50min
completed: 2026-12-07
status: complete
---

# Phase 06 Plan 21: Orders 0.2.0 Services and Erasure Summary

**Upgraded `@stallforge/orders` to `0.2.0` with additive contact-lookup and discount columns, twelve route-isolated allow-listed services, `cancel_order` with idempotent `inventory.restock`, legacy email backfill, `privacy.erasure_requested` anonymization, 0.1.0 upgrade verification, and updated docs.**

## Performance

- **Duration:** ~50 min (`2026-12-07T15:26Z` to `2026-12-07T16:15Z`, commits `9a2a7a3` through `5cb99ae`)
- **Completed:** 2026-12-07
- **Tasks:** 3 of 3
- **Files modified:** 20 (created 7, modified 13)

## Accomplishments

- Froze `packages/runtime/test/fixtures/plugin-upgrade/orders-0.1.0.json` before manifest edits and bumped `@stallforge/orders` (`plugin.json`, `package.json`, `package-lock.json`) to `0.2.0` with `crypto:use`, `inventory ^0.1.1`, nullable `email_normalized`, `email_hash`, `discount_total` (`money`), and `discount_code` columns, plus indexes on `customer_id`, `email_normalized`, and `email_hash`.
- Implemented `plugins/orders/src/email.ts` (`normalizeEmail`, `emailHashOf`) and wired checkout placement (`attempt.ts`) and staff drafts (`draft.ts`) to persist normalized/hashed email and discount snapshot fields (defaulting missing/null `discount_total` to `"0"` in service views).
- Created `plugins/orders/src/services.ts` implementing all twelve route-isolated services (`list_by_customer`, `get_order_for_customer`, `claim_guest_orders`, `update_order_contact`, `refund_order`, `cancel_order`, `get_order_for_staff`, `list_order_changes`, `get_order_notification_view`, `set_fulfillment_state`, `get_order_document_view`, `set_return_state`), exported `holdIdFor` and shared `tenderFor` in `plugins/orders/src/payments.ts`, and refactored `handlers.transition` in `plugins/orders/src/index.ts` to share `applyDimensionTransition` with `set_fulfillment_state`.
- Created `plugins/orders/src/privacy.ts` (`backfillEmailNormalized` up to 100 rows per run, `anonymizeCustomerOrders`, `anonymizeGuestOrdersByHash`, `onErasureRequested`), subscribed to `privacy.erasure_requested` in `activate`, added the `backfill-email-normalized` job, added `{ name: 'orders' }` to `packages/runtime/test/loader/plugin-upgrade.test.mjs`, and documented the twelve services and erasure behavior in `docs/plugins/orders.md`.

## Task Commits

Each task (plus the pre-edit 0.1.0 fixture snapshot) was committed atomically on `active-dev` with DCO sign-off and verified SSH signatures, then pushed to `origin/active-dev`:

1. **Pre-edit fixture freeze:** `9a2a7a3` (`test(runtime): freeze orders 0.1.0 table fixture`)
2. **Task 1 (tracer): Manifest bump, lookup/discount columns, and customer read services** - `de2dc95` (`feat(orders): add email hash, discounts, and customer order services`)
3. **Task 2: Claim, contact edit, refund and cancel with restock** - `28fcdd4` (`feat(orders): add claim, contact edit, refund, and cancel services`)
4. **Task 3: Staff/document/notification views, fulfillment/return state, backfill job, erasure, upgrade test, and docs** - `5cb99ae` (`feat(orders): add staff views, state services, erasure, and docs`)

## Files Created/Modified

- `stallforge-monorepo/packages/runtime/test/fixtures/plugin-upgrade/orders-0.1.0.json` - Frozen 0.1.0 table schema snapshot
- `stallforge-monorepo/packages/runtime/test/loader/plugin-upgrade.test.mjs` - Added `{ name: 'orders' }` additive upgrade and legacy row survival test
- `stallforge-monorepo/plugins/orders/plugin.json` - Version `0.2.0`, `crypto:use`, `inventory ^0.1.1`, additive columns/indexes, 12 services, `privacy.erasure_requested` / `privacy.erasure_completed`, and `backfill-email-normalized` job
- `stallforge-monorepo/plugins/orders/package.json` & `stallforge-monorepo/package-lock.json` - Version bump to `0.2.0`
- `stallforge-monorepo/plugins/orders/src/email.ts` - `normalizeEmail` and `emailHashOf`
- `stallforge-monorepo/plugins/orders/src/attempt.ts` & `stallforge-monorepo/plugins/orders/src/draft.ts` - Store `email_normalized`, `email_hash`, `discount_total`, and `discount_code`
- `stallforge-monorepo/plugins/orders/src/payments.ts` - Exported `holdIdFor` and shared `tenderFor`
- `stallforge-monorepo/plugins/orders/src/transitions.ts` - Added `crypto.sha256` to `OrdersSdk`
- `stallforge-monorepo/plugins/orders/src/services.ts` - All twelve allow-listed services and `applyDimensionTransition`
- `stallforge-monorepo/plugins/orders/src/privacy.ts` - Backfill job logic and erasure anonymization subscriber
- `stallforge-monorepo/plugins/orders/src/index.ts` - Activated erasure subscription, refactored `transition`, registered all service and job handlers
- `stallforge-monorepo/plugins/orders/test/support/memory-sdk.ts`, `attempt.test.ts`, `draft.test.ts`, `services.test.ts`, `privacy.test.ts`, `cross-plugin.test.ts` - Unit and host-level cross-plugin tests (247 total tests in `@stallforge/orders`)
- `stallforge-monorepo/docs/plugins/orders.md` - Added `Use Order Services From Other Plugins` and `Anonymize Orders On Erasure`

## Verification Results

| Check | Outcome | Notes |
| --- | --- | --- |
| `npm test -w @stallforge/orders` | Pass | 247/247 tests pass across 45 suites (including `services.test.ts`, `privacy.test.ts`, `cross-plugin.test.ts`) |
| `npm test -w @stallforge/inventory` | Pass | 42/42 tests pass across 5 suites |
| `node --test packages/runtime/test/loader/plugin-upgrade.test.mjs` | Pass | 2/2 pass (`customers` and `orders` 0.1.0 -> 0.2.0 additive upgrades) |
| `npm run test:import-boundary` | Pass | Boundary, dependency, and plugin import checks pass |
| `npm run test:route-policy` | Pass | 139 routes checked, 13/13 route tests pass |
| `npm run docs:check && npm run docs:build` | Pass | Docs validation passed; VitePress built cleanly in 2.46s |
| `npm run plan-ids:check && npm run brand:check` | Pass | Zero plan IDs or disallowed brand literals |
| `npm run format && npm run lint && npm run typecheck` | Pass | Biome check (1,174 files, 0 errors/warnings) and workspace TypeScript typecheck pass |
| `npm run ci:local` | Pass | `passed=13 failed=0 not-run=0` (`actionlint`, `zizmor`, `biome`, `sweep:preflight`, `act:lint`, `act:typecheck`, `act:unit`, `act:contract`, `act:route-policy`, `act:import-boundary`, `act:conformance-sqlite`, `act:conformance-pg18`, `sweep:leak-check`) |
| `npm run build -w @stallforge/database-postgres` | Pass | Built sha256 `ce662c5d935699531a14092051fe16ee050d9155eccdf146001a2431adcb3ed5`, matching `packages/runtime/image-plugins.json` (no re-pin needed) |
| `trail build` | Pass | Refreshed `.trail/cache` graph in `stallforge-monorepo` |
| `npm run test:e2e`, `npm run test:races` | Not run | Require standalone PostgreSQL `PG_TEST_URL` / `PG_PLUGIN_BUNDLE` environment; see out-of-scope fixture range note below |

## Threat Mitigations Verified (`T-06-300` to `T-06-308`, `T-06-SC`)

- **T-06-300:** None of the service handlers are mapped to any manifest route (`services.test.ts` asserts disjoint handler names), and customer-facing services return uniform `not_found` for missing, draft, or foreign orders.
- **T-06-301 & T-06-306:** All response views are allow-list built; `provider_ref`, `attempt_id`, `exchange_rate`, `snapshot_version`, and `email_hash` are never returned by views, and `email_hash` is cleared on anonymization and documented as personal data.
- **T-06-302:** `claim_guest_orders` enforces `status === 'active'`, `email_verified_at`, and normalized email cross-check before claiming unassigned non-draft rows via `applyOrderChange`.
- **T-06-303 & T-06-308:** `update_order_contact` permits edits only on `pending`/`open` and `unfulfilled` orders, blocks shipping country changes (`country_change_not_supported`), routes all writes through `applyOrderChange`, and writes field names only in `order_changes.summary`.
- **T-06-304:** `cancel_order` settles payment and calls `inventory.restock` (idempotent by `cancel:<order_id>:<line_id>` / `:<location_id>`, skipping backorder lines) before transitioning the order to `canceled`; retries after partial restock errors complete cleanly, and replays return `{ canceled: true, replayed: true, inventory: null }` without calling inventory.
- **T-06-305:** `onErasureRequested` idempotently anonymizes customer orders and `email_hash`-matched guest orders (tested via both `memorySdk` and real host event bus) and emits `privacy.erasure_completed` with `{ request_id, plugin: 'orders' }`.
- **T-06-307:** All new columns are nullable and new indexes additive; `plugin-upgrade.test.mjs` verifies additive-only DDL and intact legacy row values.
- **T-06-SC:** Zero runtime dependencies added; `package-lock.json` changed only the `@stallforge/orders` version field (`0.1.0` -> `0.2.0`).

## Deviations from Plan

1. **[Rule 1 - Correctness] `claim_guest_orders` actor and `memory-sdk.ts` `states.check` parity:** Recorded `actor: 'customer:' + customerId` on `claim_guest_orders` change rows (instead of `'system'`) for clearer attribution; updated `plugins/orders/test/support/memory-sdk.ts` `states.check` to enforce `^[a-z][a-z0-9_]{0,40}$` and include `{ from, to, allowed }` matching `packages/runtime/src/host/states.mjs`.
2. **[Rule 2 - Robustness] Retry-safe void and restock checks:** In `cancelOrder`, failed void rows from an earlier failed attempt are reset to `pending` and retried, and if all tenders already voided before a failed `returnStock`, the retry still transitions `payment_state` to `'voided'`.
3. **[Scope Boundary - Deferred] PostgreSQL test fixture ranges:** Observed during pre-flight inspection that `packages/runtime/test/fixtures/race-probe/plugin.json` and `packages/runtime/test/fixtures/pending-payment/plugin.json` declare `orders` dependency `^0.1.0`, which rejects `0.2.0` when booted in PostgreSQL e2e/race suites (`test:e2e`, `test:races`). Left untouched per `files_modified` boundary and logged in `.planning/phases/06-remaining-core-plugins-3b/deferred-items.md`.

**Total deviations:** 2 minor in-scope refinements, 1 out-of-scope observation deferred; no scope creep.

## Issues Encountered

- Initial unit tests filtered `memorySdk.orderWrites` without excluding `get`/`list` read entries logged by `noteOrders`; updated the test filters to assert exclusively on mutating operations (`insert`, `update`, `delete`, `batch`), matching `payments.test.ts` and `transitions.test.ts`.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `@stallforge/orders@0.2.0` delivers the full service, backfill, and erasure contract required by customer accounts, fulfillment records, notification templates, invoicing, and returns.
- Update `packages/runtime/test/fixtures/race-probe/plugin.json` and `pending-payment/plugin.json` (`orders` range `^0.2.0`) before running `npm run test:e2e` or `npm run test:races`.

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-07*

## Self-Check: PASSED

- Verified all 20 created/modified files exist in `stallforge-monorepo` and working tree is clean (`git status --short` empty).
- Verified commits `9a2a7a3`, `de2dc95`, `28fcdd4`, and `5cb99ae` are SSH-signed, DCO-signed, ancestors of `HEAD` (`5cb99ae2251f6afd20f3c76d8557ca4784f011e5`) on `active-dev`, and pushed to `origin/active-dev`.
