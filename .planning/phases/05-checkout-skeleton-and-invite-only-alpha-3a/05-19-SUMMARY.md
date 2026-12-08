---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 19
subsystem: testing-and-contracts
tags: [notification-local, payment-suite, slot-coverage, two-tenant, postgres-e2e, leak-detector, outbox-relay, docs]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: payment slot contract and manual/Razorpay providers, commerce runtime boot, media/public API, tenancy RLS and scoped data layer
provides:
  - plugins/notification-local required feed notification provider passing the notification slot suite
  - Six new payment slot contract scenarios derived from Razorpay reference behavior, passed by SDK fake, payment-manual, and payment-razorpay
  - scripts/check-slot-coverage.mjs (`npm run slot-coverage:check`) wired into SDK `test:contract` verifying all six alpha slots
  - Multi-tenant HTTP/outbox scope binding (`createStoreScopeResolver`, route layer scoping before idempotency, relay scope binding, serialized `relay.tick()`)
  - Concurrency fix in `plugins/orders` (`ensureHold` re-reads attempt state after `extend_hold` returns null expiry for already-committed holds)
  - packages/runtime/test/e2e/two-tenant-commerce.e2e.test.mjs (`npm run test:two-tenant`) with parallel/sequential runs and PostgreSQL catalog/RLS leak detector
  - docs/slots/notification.md, docs/slots/fulfillment.md, docs/slots/database.md, docs/testing.md
affects: [contracts payment slot shape, plugin-sdk slot suites, runtime route layer and outbox relay, orders checkout attempt, docs]

actuals:
  tokens: 40456
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "Layer binds resolved store/publishable scope via bindScope before idempotency.begin so shared Idempotency-Keys never collide across stores"
    - "createRelay serializes concurrent tick() calls per relay instance so background tickers and explicit drainOutbox callers wait for in-flight delivery"
    - "Slot coverage checker enforces suite presence, required/image eligibility, and runSlotSuite usage across the six alpha slots"

key-files:
  created:
    - plugins/notification-local/ (package.json, plugin.json, tsconfig.json, README.md, src/index.ts, test/notification-local.test.ts)
    - scripts/check-slot-coverage.mjs
    - scripts/lib/slot-coverage.mjs
    - scripts/lib/slot-coverage.test.mjs
    - packages/runtime/src/tenancy/request-scope.mjs
    - packages/runtime/test/tenancy/request-scope.test.mjs
    - packages/runtime/test/e2e/two-tenant-commerce.e2e.test.mjs
    - docs/slots/notification.md
    - docs/slots/fulfillment.md
    - docs/slots/database.md
    - docs/testing.md
    - .changeset/payment-suite-scenarios.md
  modified:
    - packages/contracts/ (slot-shapes/payment.json, slots.json, public-surface.json, specs/slot-payment.md, schemas/slot-shape.schema.json, src/slot-shapes/index.mjs, test/slot-shapes.test.mjs, test/slot-shapes-all.test.mjs)
    - packages/plugin-sdk/ (package.json, src/slot-suite.mjs, test/slot-suites.test.mjs, fixtures/fake-payment/index.mjs, fixtures/fake-payment/plugin.json)
    - templates/plugin-template/ (templates/payment/plugin.json.tpl, templates/payment/src/index.ts.tpl)
    - packages/runtime/ (package.json, src/http/layer.mjs, src/http/publishable.mjs, src/http/route.mjs, src/kernel/assemble.mjs, src/kernel/services.mjs, src/loader/routes.mjs, src/media/media.routes.mjs, src/outbox/relay.mjs, test/http/layer.test.mjs, test/outbox/retry.test.mjs)
    - plugins/orders/ (src/attempt.ts, test/attempt.test.ts)
    - docs/ (start-here.md, payment-plugin-guide.md)
    - package.json, package-lock.json

key-decisions:
  - "Fixed host route scoping, orders post-commit hold retake race, and outbox relay tick serialization encountered during multi-tenant and E2E testing rather than bypassing or weakening tests."
  - "Preserved database-postgres bundle sha256 (2b92459b...e077) verified unchanged after rebuild against packages/runtime/image-plugins.json."

patterns-established:
  - "Two-tenant leak detection queries pg_tables (p_% plugin tables) and scoped core tables under both owner and runtime RLS roles"

requirements-completed: [PLG-06]

coverage:
  - id: D1
    description: "Required local feed notification provider passes notification slot suite without network capability"
    requirement: "PLG-06"
    verification:
      - kind: unit
        ref: "npm test -w @stallforge/notification-local"
        status: pass
    human_judgment: false
  - id: D2
    description: "Payment slot contract includes six reference-derived scenarios and all payment plugins pass them"
    requirement: "PLG-06"
    verification:
      - kind: unit
        ref: "npm test -w @stallforge/payment-manual && npm test -w @stallforge/payment-razorpay && npm run test:contract"
        status: pass
    human_judgment: false
  - id: D3
    description: "Slot coverage checker verifies suite files, eligible required/image plugins, and runSlotSuite invocations for all six alpha slots"
    requirement: "PLG-06"
    verification:
      - kind: unit
        ref: "node --test scripts/lib/slot-coverage.test.mjs && npm run slot-coverage:check"
        status: pass
    human_judgment: false
  - id: D4
    description: "Two-tenant commerce run executes core flows in parallel and sequentially on PostgreSQL 18 with zero leaks across plugin and core tables"
    requirement: "PLG-06"
    verification:
      - kind: e2e
        ref: "npm run test:two-tenant"
        status: pass
    human_judgment: false
  - id: D5
    description: "Slot and testing documentation added and VitePress build passes"
    requirement: "PLG-06"
    verification:
      - kind: integration
        ref: "npm run docs:build"
        status: pass
    human_judgment: false

duration: ~3.5h
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 19: Alpha Slot Coverage & Two-Tenant Commerce Isolation Summary

**Shipped `@stallforge/notification-local`, six Razorpay-derived `payment` slot contract scenarios passed by every payment plugin, the six-slot coverage gate (`slot-coverage:check`), a parallel + sequential PostgreSQL 18 two-tenant commerce E2E run with a catalog/RLS leak detector (`test:two-tenant`), and slot/testing docs — fixing real host scoping, orders hold-retake, and outbox relay concurrency bugs uncovered along the way.**

## Accomplishments
- **Task 1 (`notification-local`)**: Implemented private workspace plugin `@stallforge/notification-local` (`required: true`, slot `notification` scope `feed`, no network capability) with `describe`, `send` (20,000-char truncation flag, `bad_input` on empty `to`/`body_text` or non-`feed` channel), `getStatus`, and `GET /plugins/notification-local/feed` (`notifications:read`, cursor pagination up to 100, newest-first). Passed the notification slot suite (`5/5` tests) and added `docs/slots/notification.md`.
- **Task 2 (Payment suite expansion + slot coverage gate)**:
  - Bumped `payment` slot contract to `0.3.0` (`packages/contracts/slot-shapes/payment.json`, `.changeset/payment-suite-scenarios.md`) adding the 6 scenarios (`createSession` idempotency by `order_id`, `capture` above authorized fails `bad_input`, `refund` idempotency by `refund_key`, `refund` above captured fails `refund_rejected`, `voidPayment` ends `canceled` or fails `not_supported`, `authorize` with empty token/payload never returns `captured`) plus `not_output` and `any_of` contract schema assertions in `slot-suite.mjs`.
  - Updated `packages/plugin-sdk/fixtures/fake-payment` and `templates/plugin-template/templates/payment` to satisfy the new cases; verified `payment-manual` (`8/8`), `payment-razorpay` (`36/36`), and `@stallforge/plugin-sdk` (`55/55`).
  - Added `scripts/lib/slot-coverage.mjs`, `scripts/check-slot-coverage.mjs`, `scripts/lib/slot-coverage.test.mjs` (`6/6`), root script `npm run slot-coverage:check`, and integrated it into `@stallforge/plugin-sdk`'s `test:contract`.
- **Task 3 (Two-tenant commerce run, leak detector & docs)**:
  - Built `packages/runtime/test/e2e/two-tenant-commerce.e2e.test.mjs` and wired `npm run test:two-tenant` (`--test-concurrency=1` over `two-tenant.test.mjs` and `two-tenant-commerce.e2e.test.mjs`).
  - Exercises two tenants with independent `store_hosts`, `order`/`order_test` number series, `publishable_keys`, and store-scoped `secret` keys running full commerce flows (media upload/embed, catalog, pricing, inventory, shipping-manual, tax-manual, cart, checkout + CORS idempotency replay, guest lookup, capture, partial refund, fulfillment, `notification-local`, `inbound.once`, outbox relay) both **in parallel** and **sequentially** with identical SKUs, handles, `Idempotency-Key` values, and inbound event ids.
  - Verifies cross-tenant `403`/`404`/Origin refusals and inspects all 21 `p_%` plugin tables plus 9 scoped core tables under owner and runtime RLS connections (`0` platform rows, exact expected per-tenant counts, `0` overlapping IDs, `0` cross-tenant markers).
  - Authored `docs/slots/fulfillment.md`, `docs/slots/database.md`, and `docs/testing.md`, linked them from `docs/start-here.md`, and updated the payment contract version reference in `docs/payment-plugin-guide.md`.

## Task Commits

All commits are SSH-signed (`Good "git" signature`), DCO signed off (`git commit -s`), and pushed to `origin active-dev` (`HEAD` and `origin/active-dev` at `aa9bb9f`).

| Commit | Type/Scope | Subject |
|---|---|---|
| `44feabf` | Task 1 | `feat(notification-local): add the local feed notification provider` |
| `031941d` | Task 2 | `feat(contracts): add payment cases taken from the reference plugin` |
| `3110080` | Task 2 | `build: check that each alpha slot has a suite and a passing plugin` |
| `d91a94a` | Deviation (runtime) | `fix(runtime): bind tenant and store scope on routes and outbox relay` |
| `80324f1` | Deviation (orders) | `fix(orders): skip stock retake when checkout attempt is already placed` |
| `606b4e2` | Task 3 | `test(runtime): run the core commerce flows for two tenants` |
| `fabca7f` | Task 3 / Docs | `docs: add the slot and testing pages` |
| `aa9bb9f` | Deviation (relay) | `fix(runtime): serialize concurrent ticks on an outbox relay` |

*(Bundle hash verification: `cd plugins/database-postgres && npm run build && sha256sum dist/*/index.mjs` yielded `2b92459bdc624ddd173d280e545420d247fd3940aba071054db04c891383e077`, already matching `packages/runtime/image-plugins.json`, so no re-pin commit was needed.)*

## Deviations from Plan

1. **Multi-tenant HTTP and outbox scope binding (`d91a94a`)**: Running two live tenants side by side revealed that publishable and staff/API-key store-scoped routes ran `idempotency.begin` before binding tenant/store `AsyncLocalStorage` scope, `store_hosts` lookups/API-key scope were not bound consistently via `request-scope.mjs`, and `relay` passed no `scope` into `liveEvents.deliver`. Implemented `createStoreScopeResolver`, early `runScopedWork` around idempotency + handler execution, CORS header preservation on replayed publishable responses, and scoped relay event delivery, plus unit tests in `layer.test.mjs` and `request-scope.test.mjs`.
2. **Orders `ensureHold` race after commit (`80324f1`)**: When the background outbox relay delivered a payment event concurrently with an in-flight checkout's `finalize` step, `inventory.extend_hold` returned `expires_at: null` for an already-`committed` hold, causing `ensureHold` to re-reserve stock under `<attempt>:hold`. Fixed `ensureHold` in `plugins/orders/src/attempt.ts` to re-read the attempt row and return `'again'` when `placed`, `failed`, or `committed === true`, with regression test in `plugins/orders/test/attempt.test.ts`.
3. **Outbox `relay.tick()` concurrency serialization (`aa9bb9f`)**: Serial `test:e2e` testing exposed an intermittent race in `pricing.e2e.test.mjs` where `background.mjs` / `relay.start()` claimed `price.changed` in flight while `drainOutbox()` called `relay.tick()`, saw `claimed: 0`, and exited before `catalog` wrote the updated price. Serialized `tick()` via a per-relay `inFlight` chain in `packages/runtime/src/outbox/relay.mjs` with a regression test in `packages/runtime/test/outbox/retry.test.mjs`.
4. **Docs cross-links & contract version note (`fabca7f`)**: Linked the new slot/testing pages from `docs/start-here.md` to avoid orphan pages under `docs:check`, used backtick repo paths on new docs pages instead of parent-directory markdown links, and bumped `version 0.2.0` -> `version 0.3.0` in `docs/payment-plugin-guide.md`.

## Verification Results (Post-`aa9bb9f`, with `PG_TEST_URL` & `PG_PLUGIN_BUNDLE` set unless noted)

| Command | Exit | Notes |
|---|---|---|
| `npm run lint` | `0` | 1077 files checked |
| `npm run typecheck` | `0` | All workspaces |
| `npm run plan-ids:check` | `0` | Passed |
| `npm run brand:check` | `0` | Passed |
| `npm run slot-coverage:check` | `0` | 6 alpha slots covered (`database-postgres`, `payment-manual`, `shipping-manual`, `tax-manual`, `notification-local`, `file-local`), 14 other slots listed |
| `npm run test:route-policy` | `0` | 125 routes checked, 12/12 tests passed |
| `npm run test:import-boundary` | `0` | Passed |
| `npm run docs:build` | `0` | VitePress built cleanly |
| `npm run test:contract` | `0` | `@stallforge/contracts` 224/224, `@stallforge/plugin-sdk` 55/55, slot suites check + coverage check passed |
| `node --test scripts/lib/slot-coverage.test.mjs` | `0` | 6/6 passed |
| `npm test -w @stallforge/notification-local` | `0` | 5/5 passed |
| `npm test -w @stallforge/payment-manual` | `0` | 8/8 passed |
| `npm test -w @stallforge/payment-razorpay` | `0` | 36/36 passed |
| `npm test -w @stallforge/orders` | `0` | 221/221 passed |
| `npm run test:two-tenant` | `0` | 2/2 passed serially (`--test-concurrency=1`) |
| `cd packages/runtime && node --test --test-concurrency=1 test/kernel/process.test.mjs "test/e2e/*.e2e.test.mjs" && npm run test:races` | `0` | 25/25 E2E + 14/14 race tests passed serially against PG 18 |
| `cd packages/runtime && node --test --test-concurrency=1 --test-force-exit test/conformance-pg.test.mjs test/database/provider-contract.test.mjs` | `0` | 6/6 passed |
| `cd plugins/database-postgres && node tools/build.mjs && node --test --test-concurrency=1 --test-force-exit test/data-conformance.test.ts test/adjust.test.ts test/scope.test.ts test/migrate.test.ts` | `0` | 47/47 passed |
| `env -u PG_TEST_URL -u PG_PLUGIN_BUNDLE npm test` | `0` | Full unit suite passed with PG env unset |

### Non-zero / Special Observations & Not-Run Items

- **`npm test` with `PG_TEST_URL` set (pre-`aa9bb9f`)**: Exited `1` because `@stallforge/runtime`'s `test` script runs `node --test "test/**/*.test.mjs"` without `--test-concurrency=1`, causing parallel PG contention on `migrate-pg.test.mjs` (`advisory lock`), `pricing.e2e.test.mjs` (prior to `aa9bb9f`), and `shipping.e2e.test.mjs` (`5000ms` checkout timeout). All three files passed (`12/12`, `exit 0`) when run serially with `--test-concurrency=1`, and the full post-`aa9bb9f` `npm test` passed (`exit 0`) with PG env unset.
- **`npm run test:e2e` without `--test-concurrency=1` (pre-`aa9bb9f`)**: Exited `1` on `inventory-race.e2e.test.mjs:157` (`0 !== 2`) under parallel E2E load. Passed (`exit 0`) after `aa9bb9f` when run serially with `--test-concurrency=1` (25/25 E2E + 14/14 races).
- **`npm run docs:check` (prior to `aa9bb9f`)**: Exited `1` solely on pre-existing repository docs issues (`media.md` orphan and 6 pre-existing links leaving `docs/` in `concepts.md`, `shipping-manual.md`, `file-storage.md`, `payment.md`, `tax.md`, `start-here.md`). Zero issues on any page added or modified here.
- **Hosted CI**: **NOT RUN** (local verification only).

## Next Phase Readiness

- All six alpha slots (`database`, `payment`, `fulfillment`, `tax`, `notification`, `file-storage`) have generated contract specs/suites and passing required/image plugins enforced by `slot-coverage:check`.
- Two-tenant commerce flow isolation is verified end to end over HTTP, outbox, RLS, and physical PostgreSQL tables (`test:two-tenant`).

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Completed: 2026-12-06*
