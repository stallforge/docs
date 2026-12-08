---
phase: 06-remaining-core-plugins-3b
plan: 01
subsystem: outbound-webhooks
tags: [webhooks, hmac, ssrf, egress, backoff, dead-letter, replay, purge, contracts, postgres]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: dynamic network egress capability (network:fetch_dynamic), shared blocked-address guard, and pinned-connect host check from plan 06-18
provides:
  - "@stallforge/outbound-webhooks@0.1.0 core plugin with per-store endpoint CRUD, outbox fan-out, HMAC-SHA256 signing with rotation overlap, 7-step backoff to dead-letter, auto-disable, cursor-paginated delivery log, replay, and retention purge"
  - "Catalogued webhook.endpoint_disabled event and RFC 0018 in @stallforge/contracts"
  - "PostgreSQL 18 real-host-guard e2e test (private DNS, literal IPv4-mapped IPv6, DNS rebinding, public signed delivery)"
  - "Plugin documentation page docs/plugins/outbound-webhooks.md linked from docs/index.md"
affects: [06-04, 06-11, admin, webhooks, notifications]

actuals:
  tokens: 28855
  tasks: 3
  commits: 4
  plan_head_before: 95af220bd4df1c60c03c6d79bed4988dd6fb008f
  plan_head_after: d9409d3958fde77669ed749dc1468fef08f0ce97

tech-stack:
  added: []
  patterns:
    - "Outbox subscriber handlers fanOut() write idempotent webhook_deliveries rows keyed on (endpoint_id, event_key, replay_n) so relay retries insert nothing new and burn no sequence numbers"
    - "Delivery claims use sdk.data.adjust with status + next_attempt_at preconditions and a 60-second lease so concurrent ticks skip claimed rows and crashed workers recover after lease expiry"
    - "Plugin URL validation in src/urls.ts performs early syntax/literal rejection only; runtime SSRF and DNS rebinding enforcement lives in the host network:fetch_dynamic guard, with the plugin blocking and disabling endpoints on host refusal codes"

key-files:
  created:
    - stallforge-monorepo/plugins/outbound-webhooks/plugin.json
    - stallforge-monorepo/plugins/outbound-webhooks/package.json
    - stallforge-monorepo/plugins/outbound-webhooks/tsconfig.json
    - stallforge-monorepo/plugins/outbound-webhooks/src/index.ts
    - stallforge-monorepo/plugins/outbound-webhooks/src/pipeline.ts
    - stallforge-monorepo/plugins/outbound-webhooks/src/urls.ts
    - stallforge-monorepo/plugins/outbound-webhooks/src/routes.ts
    - stallforge-monorepo/plugins/outbound-webhooks/test/support/memory-sdk.ts
    - stallforge-monorepo/plugins/outbound-webhooks/test/pipeline.test.ts
    - stallforge-monorepo/plugins/outbound-webhooks/test/urls.test.ts
    - stallforge-monorepo/plugins/outbound-webhooks/test/routes.test.ts
    - stallforge-monorepo/plugins/outbound-webhooks/test/delivery.test.ts
    - stallforge-monorepo/packages/contracts/rfc/0018-webhook-endpoint-disabled-event.md
    - stallforge-monorepo/packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs
    - stallforge-monorepo/docs/plugins/outbound-webhooks.md
  modified:
    - stallforge-monorepo/package-lock.json
    - stallforge-monorepo/packages/contracts/event-catalog.json
    - stallforge-monorepo/packages/contracts/public-surface.json
    - stallforge-monorepo/packages/runtime/test/setup/commerce.mjs
    - stallforge-monorepo/docs/index.md

key-decisions:
  - "Confirmed Owner Decision #9 from source (loader-adapter.mjs, services.mjs, assemble.mjs, jobs.mjs): host.jobs.execute invokes call(plugin, handler, null) outside any request scope, so services.scopeSupplier supplies the ambient single-tenant/single-store scope before 1.0 and no multi-store job loop exists"
  - "Normalized HostError('bad_input', ..., { reason: 'bad_url' }) from runtime/src/host/errors.mjs into 'bad_url' inside attemptDelivery so real host refusals map identically to the unit double's { code: 'bad_url' }"
  - "Added retry loop (up to 8 attempts on conflict) in replayDelivery so concurrent replays allocate distinct replay_n and sequence_number without failing"
  - "Kept all 9 owner gaps recorded transparently as implemented behavior (single store-wide signing_secret, settings-sourced envelope_tenant_id/envelope_store_id, content-derived evt_ id, allow-listed payload snapshot, no private-address override in plugin)"

patterns-established:
  - "commerce.mjs bootOptions accepts an optional network override object and runJob falls back to host.jobs.runJob for manifest-declared plugin jobs without touching runtime source"

requirements-completed:
  - WHK-01
  - WHK-02
  - WHK-03
  - WHK-04
  - WHK-05
  - WHK-06
  - WHK-07
  - WHK-08
  - WHK-09
  - COR-19

coverage:
  - id: D1
    description: "Outbox fan-out subscribes to catalogued events, creates idempotent sequence-numbered deliveries with allow-listed payloads, and signs deliveries with HMAC-SHA256 plus rotation overlap"
    requirement: WHK-01
    verification:
      - kind: unit
        ref: "plugins/outbound-webhooks/test/pipeline.test.ts#activate subscribes to all declared events and delivers one signed POST"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/pipeline.test.ts#re-running the same event inserts nothing and burns no sequence number"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/pipeline.test.ts#payload fields outside the allow-list are stripped from stored row and sent body"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/pipeline.test.ts#signature header adds previous secret during overlap window"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/pipeline.test.ts#two endpoints keep independent sequence counters"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/pipeline.test.ts#unset signing secret sends nothing, keeps attempt 0, and sets last_error"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/pipeline.test.ts#concurrent deliverDue calls claim each row once and send only one POST"
        status: pass
    human_judgment: false
  - id: D2
    description: "Registration-time URL validation and IPv4/IPv6 classifier reject http, userinfo, non-443/8443 ports, local names, and IP literals (matching contracts isBlockedAddress), and endpoint CRUD/enable routes enforce policies and idempotency"
    requirement: WHK-07
    verification:
      - kind: unit
        ref: "plugins/outbound-webhooks/test/urls.test.ts#accepts https endpoints on default or 8443 port"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/urls.test.ts#rejects non-https, userinfo, disallowed ports, local names, long URLs, and IP literals with distinct reasons"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/urls.test.ts#matches contract isBlockedAddress across all private and public test addresses"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/urls.test.ts#fails closed on unparseable inputs"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/routes.test.ts#createEndpoint validates input, enforces 50-cap and uniqueness, and audits host only"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/routes.test.ts#listEndpoints paginates by cursor, update checks version, and delete removes row"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/routes.test.ts#enableEndpoint reactivates disabled endpoint and moves held rows back to pending in batches of 50"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/routes.test.ts#manifest routes carry policies and required idempotency on mutating methods"
        status: pass
      - kind: integration
        ref: "npm run test:route-policy"
        status: pass
    human_judgment: false
  - id: D3
    description: "Failed deliveries follow the 7-step backoff schedule (1341 min over 8 attempts) to dead-letter, host refusals block immediately without retry, endpoints auto-disable with catalogued webhook.endpoint_disabled, and delivery log/replay/purge work"
    requirement: WHK-05
    verification:
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#retry delays sum between 1320 and 1500 minutes over 8 total attempts"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#eight failing attempts follow the schedule, then dead-letter, disable once, and hold backlog"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#3xx redirects are never followed and retry, and timeouts or failures retry"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#host refusals block immediately without retries and disable the endpoint"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#expired previous_valid_until omits previous secret signature and deleted endpoint cancels delivery"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#listDeliveries filters, sorts newest first, and paginates by cursor"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#replayDelivery clones finished rows with new replay_n and sequence_number, handles concurrency, and blocks invalid states"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#purgeDeliveries deletes finished rows older than retention_days and preserves recent or pending rows"
        status: pass
      - kind: unit
        ref: "plugins/outbound-webhooks/test/delivery.test.ts#ALLOW_LISTS and SUBSCRIBED_EVENTS match event-catalog schemas"
        status: pass
      - kind: integration
        ref: "npm run test:contract"
        status: pass
    human_judgment: false
  - id: D4
    description: "Real host network:fetch_dynamic guard and crypto area enforce SSRF/rebinding protections end-to-end on PostgreSQL 18 (private DNS, bypassed IPv4-mapped IPv6 literal, DNS rebinding, and signed public delivery)"
    requirement: COR-19
    verification:
      - kind: e2e
        ref: "packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs#outbound-webhooks reacts to the real host egress guard across private DNS, literal IPv4-mapped IPv6, DNS rebinding, and public delivery"
        status: pass
    human_judgment: false
  - id: D5
    description: "Outbound webhooks documentation page and docs/index.md link pass docs check and VitePress build"
    requirement: WHK-06
    verification:
      - kind: other
        ref: "npm run docs:check && npm run docs:build"
        status: pass
    human_judgment: false

duration: 41min
completed: 2026-12-07
status: complete
---

# Phase 6 Plan 01: Outbound Webhooks Plugin Summary

**Shipped `@stallforge/outbound-webhooks@0.1.0` with per-store HTTPS endpoint registration, outbox fan-out, HMAC-SHA256 signing and key-rotation overlap, 7-step exponential backoff to dead-letter, immediate blocking on host egress refusals, catalogued `webhook.endpoint_disabled` emission, cursor-paginated delivery log with concurrent-safe replay, retention purge, PostgreSQL 18 real-host-guard E2E proof, and plugin documentation.**

## Performance

- **Duration:** ~41 min (started `2026-12-07T14:05:37Z`, completed `2026-12-07T14:46Z`, including full `npm test` across all workspaces and full `npm run ci:local` with `act:conformance-pg18`)
- **Started:** 2026-12-07T14:05:37Z
- **Completed:** 2026-12-07T14:46Z
- **Tasks:** 3 of 3
- **Files modified:** 20

## Accomplishments

- **Task 1 (tracer):** Created `@stallforge/outbound-webhooks` (`plugin.json`, `package.json`, `tsconfig.json`, `package-lock.json` offline lockfile entry) with capabilities `data:own`, `events:emit`, `events:subscribe`, `settings:read`, `network:fetch`, `network:fetch_dynamic`, `crypto:use`, and `audit:write`. Implemented `fanOut`, `nextSequence`, `buildEnvelope`, `signatureHeader` (current + rotation overlap window), and lease-claimed `deliverDue`/`attemptDelivery` in `src/pipeline.ts`, plus event/job handlers in `src/index.ts`, verified by 7 unit tests in `test/pipeline.test.ts` on a reference-store SDK double.
- **Task 2 (URL validation & endpoint routes):** Created pure registration-time URL validator and IPv4/IPv6 classifier (`src/urls.ts`) matching `@stallforge/contracts`' `isBlockedAddress` across all private/reserved/mapped ranges while clearly stating that the host guard enforces delivery-time protection. Implemented `POST /endpoints`, `GET /endpoints`, `PUT /endpoints/:id`, `DELETE /endpoints/:id`, and `POST /endpoints/:id/enable` in `src/routes.ts` with `webhooks:read`/`webhooks:write` policies, `idempotency: "required"` on mutating routes, 50-endpoint cap, host-only audit records, and batched (`50`) release of `held` rows on re-enable (`test/urls.test.ts`, `test/routes.test.ts`).
- **Contracts & RFC 0018:** Added `packages/contracts/rfc/0018-webhook-endpoint-disabled-event.md`, registered `webhook.endpoint_disabled` (`{ endpoint_id, reason }`, `additionalProperties: false`) in `packages/contracts/event-catalog.json`, and refreshed `packages/contracts/public-surface.json` via `npm run surface:write -w @stallforge/contracts`.
- **Task 3 (retry, dead-letter, replay, purge, E2E, docs):** Completed failure mapping (`RETRY_DELAYS_MINUTES = [1, 5, 15, 60, 180, 360, 720]`, `MAX_ATTEMPTS = 8` for 1341 min backoff), immediate `blocked` termination on `network_address_denied`/`network_domain_denied`/`bad_url`, `disableEndpoint` once-only event/audit emission, `held` status transition on inactive endpoints, `GET /deliveries` (`listDeliveries`), concurrent-safe `POST /deliveries/:id/replay` (`replayDelivery`), `purgeDeliveries` (`purgeJob`), real-host-guard PostgreSQL 18 E2E coverage (`packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs`), and `docs/plugins/outbound-webhooks.md` linked from `docs/index.md`.

## Task Commits

Each task was committed atomically on `active-dev` with DCO sign-off (`-s`) and verified SSH signatures, then pushed to `origin/active-dev`:

1. **Task 1 (tracer): manifest, fan-out, and signed delivery** — `d27d993` (`feat(outbound-webhooks): add manifest, fan-out, and signed delivery`)
2. **Task 2: URL validation and endpoint routes** — `ec555d9` (`feat(outbound-webhooks): add url validation and endpoint routes`)
3. **Contracts: `webhook.endpoint_disabled` catalog entry and RFC 0018** — `925fbbe` (`feat(contracts): add webhook.endpoint_disabled event and spec`)
4. **Task 3: retry, dead-letter, replay, purge, real-guard E2E, and docs** — `d9409d3` (`feat(outbound-webhooks): add retry, replay, purge, e2e test, and docs`)

Ledger check: `plan_head_before` = `95af220bd4df1c60c03c6d79bed4988dd6fb008f`, `plan_head_after` = `d9409d3958fde77669ed749dc1468fef08f0ce97`, measured commit count = `4`.

## Files Created/Modified

- `stallforge-monorepo/plugins/outbound-webhooks/plugin.json` — Manifest declaring tables (`webhook_endpoints`, `webhook_sequences`, `webhook_deliveries`), secret/config settings, policies, capabilities (`network:fetch` + `network:fetch_dynamic`), subscribed/emitted events, 7 routes, and 2 jobs
- `stallforge-monorepo/plugins/outbound-webhooks/package.json` & `tsconfig.json` — Package `@stallforge/outbound-webhooks@0.1.0` wired to `#sdk` and dev-only `#contracts/*`
- `stallforge-monorepo/plugins/outbound-webhooks/src/index.ts` — Plugin module (`activate`, `dispose`) and `handlers` map (`onEvent_*`, `deliverJob`, `purgeJob`, 7 route handlers)
- `stallforge-monorepo/plugins/outbound-webhooks/src/pipeline.ts` — `fanOut`, `nextSequence`, `buildEnvelope`, `signatureHeader`, `deliverDue`, `attemptDelivery`, `disableEndpoint`, `purgeDeliveries`
- `stallforge-monorepo/plugins/outbound-webhooks/src/urls.ts` — Registration-time `validateEndpointUrl` and `isPrivateAddress`
- `stallforge-monorepo/plugins/outbound-webhooks/src/routes.ts` — `createEndpoint`, `listEndpoints`, `updateEndpoint`, `deleteEndpoint`, `enableEndpoint`, `listDeliveries`, `replayDelivery`
- `stallforge-monorepo/plugins/outbound-webhooks/test/support/memory-sdk.ts` — Reference-store SDK double (contract-validated against the real host guard & crypto in E2E)
- `stallforge-monorepo/plugins/outbound-webhooks/test/pipeline.test.ts` — 7 fan-out, allow-list, signature, rotation, sequence, unset-secret, and race tests
- `stallforge-monorepo/plugins/outbound-webhooks/test/urls.test.ts` — 4 URL syntax and `isBlockedAddress` parity tests
- `stallforge-monorepo/plugins/outbound-webhooks/test/routes.test.ts` — 4 endpoint CRUD, cap, batch re-enable, and route policy tests
- `stallforge-monorepo/plugins/outbound-webhooks/test/delivery.test.ts` — 9 retry schedule, dead-letter, host refusal blocking, redirect refusal, rotation expiry, delivery log, replay, purge, and event-catalog consistency tests
- `stallforge-monorepo/packages/contracts/rfc/0018-webhook-endpoint-disabled-event.md` — RFC for `webhook.endpoint_disabled`
- `stallforge-monorepo/packages/contracts/event-catalog.json` & `public-surface.json` — Added `webhook.endpoint_disabled` schema and updated surface hash
- `stallforge-monorepo/packages/runtime/test/setup/commerce.mjs` — Test helper forwarding optional `network` seams and supporting manifest-declared `jobs` in `runJob`
- `stallforge-monorepo/packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs` — Live PostgreSQL 18 + real `network.mjs` + real `areas.mjs` E2E test
- `stallforge-monorepo/docs/plugins/outbound-webhooks.md` & `docs/index.md` — Plugin documentation and index entry
- `stallforge-monorepo/package-lock.json` — Offline lockfile entry for `@stallforge/outbound-webhooks`

## Verification Results

| Check | Outcome | Notes |
| --- | --- | --- |
| `npm test -w @stallforge/outbound-webhooks` | Pass | 24/24 pass across `pipeline.test.ts`, `urls.test.ts`, `routes.test.ts`, `delivery.test.ts` |
| `npm test` (all workspaces) | Pass | Root scripts 96/96, `cli` 56/56, `contracts` 355/355, `plugin-sdk` 239/239, `runtime` 843/843 (160 skipped needing PG env vars), `cart` 64/64, `catalog` 17/17, `customers` 10/10, `database-postgres` 121/121, `file-local` 10/10, `inventory` 42/42, `notification-local` 5/5, `orders` 221/221, `outbound-webhooks` 24/24, `payment-manual` 8/8, `payment-razorpay` 36/36, `pricing` 29/29, `promotions` 34/34, `shipping-manual` 14/14, `tax-manual` 23/23, `plugin-template` 13/13, `docs` 4/4 |
| `outbound-webhooks-egress.e2e.test.mjs` (live PG18) | Pass | 1/1 pass (15.4s) against `postgres://...@127.0.0.1:55432/stallforge` + built `database-postgres-0.1.0` bundle (`resources: created=16 removed=16 remaining=0`, leak check passed) |
| `checkout.e2e.test.mjs` & `two-tenant-commerce.e2e.test.mjs` (live PG18) | Pass | 2/2 pass with `outbound-webhooks` loaded into `bootCommerce` (`leak check passed`) |
| `npm run test:contract` | Pass | Exits 0 with `webhook.endpoint_disabled` and all slot suites |
| `npm run test:route-policy` | Pass | 139 routes checked; all 7 `outbound-webhooks` routes carry policies |
| `npm run test:import-boundary` | Pass | Boundary, dependency allow-list, and plugin import checks pass |
| `npm run test:conformance-sqlite` | Pass | 4/4 pass with `outbound-webhooks` present |
| `npm run lint` & `npm run typecheck` | Pass | `biome check --error-on-warnings .` (1,157 files, 0 errors/warnings) + all workspaces `tsc -p tsconfig.json` pass |
| `npm run build --workspaces --if-present` | Pass | `@stallforge/database-postgres` built (`sha256 ce662c5d935699531a14092051fe16ee050d9155eccdf146001a2431adcb3ed5`, matching `packages/runtime/image-plugins.json`; no re-pin needed); VitePress docs built in 2.60s |
| `npm run docs:check`, `plan-ids:check`, `brand:check` | Pass | All exit 0 |
| `npm run ci:local` | Pass | `passed=13 failed=0 not-run=0` (`actionlint`, `zizmor`, `biome`, `sweep:preflight`, `act:lint`, `act:typecheck`, `act:unit`, `act:contract`, `act:route-policy`, `act:import-boundary`, `act:conformance-sqlite`, `act:conformance-pg18`, `sweep:leak-check`) |
| `trail build` (monorepo + root) | Pass | Both `.trail/cache` graphs rebuilt cleanly |

## Owner Decisions Verified & Recorded

- **Decision 7 (manifest capabilities from `06-18`):** Adopted `network:fetch` + `network:fetch_dynamic` and omitted `network` block verbatim from `06-18`.
- **Decision 9 verification (`loader-adapter.mjs`, `services.mjs`, `assemble.mjs`, `jobs.mjs`):** Confirmed that `createKernelLoader` passes `context.scope` to `createHostAreas` (`packages/runtime/src/kernel/loader-adapter.mjs:71`), `assemble.mjs` updates `loader.host.setScope(services.scopeSupplier)` after `scopeResolver.refresh()`, and `createJobs.execute` invokes `call(job.plugin, job.handler, null)` (`packages/runtime/src/host/jobs.mjs:142`) without entering a per-store `scopeResolver.run(...)`. Scheduled jobs therefore run under the host's ambient default single-tenant/single-store scope before 1.0, and no multi-store job loop is available via the SDK.
- **Open SDK/host & Phase 7 items documented in plan (no invention/workaround):**
  1. Single store-wide `signing_secret` + `signing_secret_previous` (`WHK-04` per-endpoint secrets require a host `derive` capability on `crypto.hmac`).
  2. `envelope_tenant_id` / `envelope_store_id` sourced from plugin settings until the host exposes scope IDs to plugins (`WHK-01`).
  3. Envelope `id` (`evt_<sha256_prefix>`) is content-derived because outbox subscriber handlers receive payloads only (`WHK-09`).
  4. Event `data` snapshots filter the event payload (`ALLOW_LISTS`) until emitters widen payloads or a snapshot convention exists (`WHK-03`).
  5. No plugin-side `allow_private_addresses` or `allowLoopback` setting (`WHK-07`); `allowLoopback` is host-test-only.
  6. Subscribes only to catalogued events present at plan time (`order.placed`, `payment.refunded`, `payment.dispute_opened`).
  7. `WHK-06` delivery log & replay admin UI screen belongs to Phase 7; API endpoints are shipped here.

## Threat Register Verification

- **T-06-04 / T-06-05 (SSRF & DNS rebinding / IPv4-mapped IPv6):** Early registration rejection in `src/urls.ts`; runtime enforcement delegated strictly to host `network:fetch_dynamic` (`network.mjs` + `pinned-request.mjs`). Proven against real host guard on PostgreSQL 18 across private DNS, bypassed `[::ffff:7f00:1]`, DNS rebinding (`93.184.216.34` -> `127.0.0.1`), and public signed delivery.
- **T-06-06 (Forged signatures):** `sdk.crypto.hmac` signs `${timestamp}.${body}` using host-vaulted `signing_secret` (and `signing_secret_previous` within `previous_valid_until`); plugin never reads secret values.
- **T-06-07 (Captured delivery replay):** Signed timestamp in string; receivers instructed in docs to enforce timestamp tolerance and deduplicate on `Webhook-Id`; management actions audit-logged.
- **T-06-08 (Sensitive field disclosure):** `ALLOW_LISTS` strips payloads before storage and delivery; `delivery.test.ts` asserts consistency against `event-catalog.json`; `last_error` holds short codes only; `purgeDeliveries` bounds retention by `retention_days`.
- **T-06-SC (Supply chain):** Zero new runtime or external dependencies; only `@stallforge/outbound-webhooks` workspace entry added via `npm install --offline --ignore-scripts`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Real HostError normalization for `bad_url`**
- **Found during:** Task 3 (building `packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs`)
- **Issue:** `packages/runtime/src/host/errors.mjs` constructs `bad_url` refusals with `code: 'bad_input'` and `details: { reason: 'bad_url' }`, whereas the plan/double used `code: 'bad_url'`.
- **Fix:** Added `effectiveErrorCode(err)` in `src/pipeline.ts` to map `{ code: 'bad_input', details: { reason: 'bad_url' } }` to `'bad_url'` while retaining direct `{ code: 'bad_url' }` support.
- **Files modified:** `stallforge-monorepo/plugins/outbound-webhooks/src/pipeline.ts`
- **Verification:** `plugins/outbound-webhooks/test/delivery.test.ts` and `packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs` pass.
- **Committed in:** `d9409d3`

**2. [Rule 1 - Bug] `replayDelivery` concurrency retry loop & order_by index clarity**
- **Found during:** Task 3 (`replayDelivery` concurrent test & `tsc` strictness)
- **Issue:** A single retry on `conflict` in `replayDelivery` is insufficient when >2 replays collide, and `callReq` in test helpers needed `Record<string, Plain>` instead of `Record<string, never>` for TypeScript 7.
- **Fix:** Updated `replayDelivery` to retry `conflict` up to 8 times recalculating `nextReplay` and `nextSequence`, and typed `callReq(overrides: Record<string, Plain>)`.
- **Files modified:** `stallforge-monorepo/plugins/outbound-webhooks/src/routes.ts`, `test/routes.test.ts`, `test/delivery.test.ts`
- **Verification:** `npm test -w @stallforge/outbound-webhooks` and `npm run typecheck` pass.
- **Committed in:** `ec555d9`, `d9409d3`

**3. [Rule 3 - Blocking] Extended `test/setup/commerce.mjs` for manifest job invocation and network seams**
- **Found during:** Task 3 (writing `outbound-webhooks-egress.e2e.test.mjs`)
- **Issue:** `commerce.mjs` previously ignored custom `network` test seams (`resolve`, `pinned`, `allowLoopback: false`) and `commerce.runJob` only dispatched `services`, not manifest `jobs` (`deliver-webhooks`).
- **Fix:** Extended `bootOptions`/`bootCommerce` to merge optional `network` options and updated `runJob` to fall back to `live.kernel.loader.host.jobs.runJob(plugin, service)` for manifest-declared jobs without modifying `packages/runtime/src`.
- **Files modified:** `stallforge-monorepo/packages/runtime/test/setup/commerce.mjs`
- **Verification:** `outbound-webhooks-egress.e2e.test.mjs`, `checkout.e2e.test.mjs`, and `two-tenant-commerce.e2e.test.mjs` pass on PostgreSQL 18 with zero leak-check errors.
- **Committed in:** `d9409d3`

---

**Total deviations:** 3 auto-fixed (2 Rule 1 bugs, 1 Rule 3 test-helper blocker); zero scope creep, zero edits under `packages/runtime/src`.

## Issues Encountered

None. `database-postgres` bundle SHA-256 (`ce662c5d935699531a14092051fe16ee050d9155eccdf146001a2431adcb3ed5`) remained identical to `packages/runtime/image-plugins.json`, so no image re-pin commit was required.

## User Setup Required

None - no external service configuration required. Operators configure `signing_secret` (and optionally `signing_secret_previous`, `previous_valid_until`, `envelope_tenant_id`, `envelope_store_id`) via plugin settings before expecting outbound delivery.

## Next Phase Readiness

- `outbound-webhooks` (`0.1.0`) is installed, active across boot tests, documented, and ready for Phase 6 plans (`06-04` / `06-11`) and Phase 7 admin UI screens (`WHK-06`).
- Adding future catalogued events (customer, fulfillment, stock) requires only adding event names to `SUBSCRIBED_EVENTS`, `plugin.json` `events.subscribes`, and `ALLOW_LISTS`.

## Self-Check: PASSED

- Verified all 15 created files and 5 modified files exist on disk and are committed on `active-dev`.
- Verified commits `d27d993`, `ec555d9`, `925fbbe`, and `d9409d3` are ancestors of `HEAD` (`d9409d3`), SSH-signed, DCO-signed, and pushed to `origin/active-dev`.

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-07*
