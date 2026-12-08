---
phase: 06-remaining-core-plugins-3b
plan: 08
subsystem: runtime-http-housekeeping
tags: [batch, cache, vary, outbox, housekeeping, retention, idempotency, sessions]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: cart plugin already subscribed to housekeeping.run; response cache and invalidation events
provides:
  - Accepted RFC 0017 (batch route, cache headers, housekeeping) with the owner's seven answers recorded
  - POST /api/batch/:plugin/:resource, non-atomic, 50 operations at most, each dispatched through the normal layer
  - Per-request Cache-Control and Cache-Tag on cached public handlers, Vary union, refusal to cache answers that vary on other request headers
  - cache.purge_requested announced after a clean delivery; housekeeping.run emitted per store scope
  - Four HOUSEKEEPING_* settings; idempotency, outbox and session purge keep windows

affects: [06-01, 06-11, cart, webhooks]

actuals:
  tokens: 0
  tasks: 3
  commits: 8
  plan_head_before: 67cd54a
  plan_head_after: 9c2c5a9

key-files:
  created:
    - stallforge-monorepo/packages/contracts/rfc/0017-batch-route-cache-headers-housekeeping.md
    - stallforge-monorepo/packages/contracts/test/event-catalog-housekeeping.test.mjs
    - stallforge-monorepo/packages/runtime/src/http/bulk.routes.mjs
    - stallforge-monorepo/packages/runtime/src/http/vary.mjs
    - stallforge-monorepo/packages/runtime/test/http/bulk.test.mjs
    - stallforge-monorepo/packages/runtime/test/http/cache-headers.test.mjs
    - stallforge-monorepo/packages/runtime/test/kernel/housekeeping.test.mjs
    - stallforge-monorepo/.changeset/runtime-batch-cache-housekeeping.md
  modified:
    - stallforge-monorepo/packages/contracts/event-catalog.json
    - stallforge-monorepo/packages/contracts/public-surface.json
    - stallforge-monorepo/packages/contracts/CHANGELOG.md
    - stallforge-monorepo/packages/runtime/src/http/core.routes.mjs
    - stallforge-monorepo/packages/runtime/src/http/layer.mjs
    - stallforge-monorepo/packages/runtime/src/http/response-cache.mjs
    - stallforge-monorepo/packages/runtime/src/loader/routes.mjs
    - stallforge-monorepo/packages/runtime/src/kernel/services.mjs
    - stallforge-monorepo/packages/runtime/src/kernel/assemble.mjs
    - stallforge-monorepo/packages/runtime/src/outbox/relay.mjs
    - stallforge-monorepo/packages/runtime/src/config/schema.mjs
    - stallforge-monorepo/packages/runtime/src/idempotency/store.mjs
    - stallforge-monorepo/packages/runtime/src/auth/sessions.mjs
    - stallforge-monorepo/packages/runtime/src/auth/service.mjs
    - stallforge-monorepo/packages/runtime/src/auth/customer-sessions.mjs
    - stallforge-monorepo/packages/runtime/docs/configuration.md
    - stallforge-monorepo/packages/runtime/docs/worker.md
    - stallforge-monorepo/docs/api.md
    - stallforge-monorepo/docs/caching.md

key-decisions:
  - "RFC 0017 accepted by the owner 2026-12-07 with all seven recommendations; plan kept as one plan"
  - "Batch is non-atomic only (atomic:true answers atomic_unsupported); inner idempotency keys are <key>:<index>"
  - "Idempotency replay window stays 24 h; keep windows only control deletion"
  - "Cart pruning stays in the cart plugin; this plan only emits and catalogs housekeeping.run"

requirements-completed: [COR-21, PRF-08, HKP-01, HKP-02, HKP-04]

status: complete
completed: 2026-12-07
---

# Phase 6 Plan 08: Batch route, per-request cache headers, housekeeping Summary

**One non-atomic batch route, per-request cache headers with Vary handling and purge announcements, and configurable retention for outbox, idempotency and session rows with a `housekeeping.run` event.**

## Task Commits

0. **Draft RFC (first run):** `67cd54a` docs(contracts): add draft rfc for batch, cache headers, housekeeping
1. **RFC accepted:** `6252ff1` docs(contracts): accept the batch, cache headers, housekeeping rfc
2. **Task 1:** `fecb930` feat(runtime): add a batch route that runs each operation on its own
3. **Task 2, catalog:** `ea5e570` feat(contracts): add cache purge and housekeeping run events
4. **Task 2, headers:** `d161207` feat(runtime): set cache headers per request and merge vary
5. **Task 2, purge:** `3d0c784` feat(runtime): announce cache purges after an event is delivered
6. **Task 3:** `6c13176` feat(runtime): add housekeeping retention settings and run event
7. **Changeset:** `6e75e3e` chore: add changeset for batch route, cache headers, housekeeping
8. **Test fix:** `9c2c5a9` test(runtime): expect customer session purge after the keep window

`commits: 8` counts the draft, which `plan_head_before` (`67cd54a`) is itself.

## Verification

- Targeted runtime and contracts tests for every changed area: pass (60 pass, 0 fail, 6 skipped PostgreSQL in the last combined run).
- `check-routes`, `surface:check`, `docs-check`, `plan-ids:check`, `biome check --error-on-warnings .`: pass.
- Bundle hash: rebuilt `@stallforge/database-postgres`; hash `ce662c5d…` equals `packages/runtime/image-plugins.json`. No re-pin was needed.
- `npm run ci:local` (first full run): passed=12, failed=1, not-run=0. The failed job was `act:unit`.
  - One real failure was caused by this plan: the customer session purge test in `test/host/sessions-area.test.mjs` expected an expired session to be purged after 10 minutes. Sessions are now kept for `HOUSEKEEPING_SESSION_DAYS` first. Test updated in `9c2c5a9` (it now checks 0 at 10 minutes and 1 after 31 days).
  - The same run also had an orders test (`privacy.test.ts`, a key conflict in `seedLegacyOrder`) fail. It passes on its own and is in code this plan did not touch. It did not recur.
- `act:unit` re-run alone after the fix: first re-run failed in `test/conformance.test.mjs` ("circuit breaker opened" for the test plugin `c-data`, a slow 17 s run); the conformance test passed 3 of 3 times when run locally; a second re-run of `act:unit` succeeded on both shards. I treat the conformance and orders failures as load flakes, but I did not find their root cause. **Not re-run:** a second full `ci:local` after the test fix. The other jobs (contract, route-policy, import-boundary, conformance on SQLite and PostgreSQL 18, leak check, lint, typecheck) passed in the first full run, and only a test file changed since.
- `npm run freeze:check`: READY TO FREEZE; `plugin-pin` pass; warnings are the open owner actions and `postgres-runtime` (no local PG_TEST_URL).
- PostgreSQL runtime tests are skipped locally (not run); PostgreSQL 18 conformance passed in `act:conformance-pg18`. The worker housekeeping test with PG data was not run locally.

## Deviations from Plan

1. **[Rule 1 - Bug] Relay passes the row's own scope to delivery.** On SQLite there is no row-level security, so the platform pass could claim store rows and deliver them with the platform scope. The `cache.purge_requested` row then never appeared. Fixed in `relay.mjs` and noted in the commit body.
2. **[Plan test replaced]** The plan's derived-key test was self-contradictory (a new outer key means new inner keys). Replaced by a pre-run direct request under `k1:0` and a test that a 207 answer replays for the same outer key.
3. **[Rule 1] Session test updated** (see Verification), because retention behaviour changed on purpose.
4. **`configuration.md`:** adding four rows made Biome re-align the whole table, so the diff there is larger than the four rows.
5. **Process:** `9c2c5a9` is a separate test commit rather than a fixup, because earlier commits were already pushed and no rewrite is allowed.

## Threat Disposition

| Threat | Result |
|---|---|
| T-06-34 per-operation authorization | mitigated: each operation is dispatched as a full request with the caller's forwarded credentials, so it meets the same route policy; tested with a denied inner operation |
| T-06-35 private answer marked public | mitigated: Cache-Control public is set only on cached public handlers; other answers stay no-store |
| T-06-36 unbounded idempotency and session growth | mitigated: purge by keep window for idempotency, outbox, staff and customer sessions, with settings |
| T-06-37 housekeeping deleting business or audit data | mitigated: purges touch only completed or expired operational rows; survival test covers pending outbox rows, recent rows and audit data |
| T-06-150 vary-header answers cached | mitigated: answers that vary on other request headers are not stored; Vary is unioned |
| T-06-151 batch DoS | mitigated: 50 operations at most, run serially, outer key at most 200 characters |
| T-06-152 retry applies an operation twice | mitigated: derived inner keys `<key>:<index>` and replay of the stored 207 for the same outer key |
| T-06-153 purge event leak | accepted, as in the RFC: the purge event carries only cache tags, is announced only after a clean delivery and never for itself or the platform scope |

## Known Stubs

None.

## Next Phase Readiness

- Cart pruning already reacts to `housekeeping.run`; other plugins can subscribe to it.
- Open point: the two load flakes above (orders `privacy.test.ts` seed conflict, runtime `conformance.test.mjs` breaker) are not explained.

## Self-Check: PASSED

All listed commits are on `active-dev` and pushed.
