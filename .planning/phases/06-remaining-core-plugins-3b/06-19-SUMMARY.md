---
phase: 06-remaining-core-plugins-3b
plan: 19
subsystem: runtime host (slot dispatch, network area), plugin-sdk test kit
tags: [slots, notification, channel-routing, secrets, network, host-fake, rfc]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: plan 06-18 dynamic egress and shared address guard in network.mjs and host-fake.mjs (landed first)
provides:
  - channel-scoped routing for slots.call on the real host and the test kit (exact scope_value, then unscoped, else not_found; named provider accepted when it is a claimant)
  - header-only secret placeholder filling in network.fetch on the real host (static and dynamic paths) and the test kit
  - accepted RFCs 0016 (channel-scoped slot routing) and 0015 (header-only secret placeholders)
affects: [06-04 notification core plugin, 06-17 HTTP-API email provider, any plugin using network.fetch with secrets]

actuals:
  tokens: 12300
  tasks: 2
  commits: 4
plan_head_before: 36b79c39e87388aec837f3953d4f7b3f9c88be8f
plan_head_after: 95af220bd4df1c60c03c6d79bed4988dd6fb008f

tech-stack:
  added: []
  patterns:
    - "loader.claimants(slot, scopeValue) ranks exact scope_value claimants (0) before unscoped claimants (1); undefined scopeValue keeps the old list"
    - "secret placeholders are a header-value-only feature; body and URL are plain text"

key-files:
  created:
    - stallforge-monorepo/packages/contracts/rfc/0016-channel-scoped-slot-routing.md
    - stallforge-monorepo/packages/contracts/rfc/0015-secret-substitution-headers-only.md
    - stallforge-monorepo/packages/runtime/test/host/channel-routing.test.mjs
    - stallforge-monorepo/packages/runtime/test/host/network-secret-headers.test.mjs
    - stallforge-monorepo/.changeset/host-provider-support.md
  modified:
    - stallforge-monorepo/packages/runtime/src/host/dispatch.mjs
    - stallforge-monorepo/packages/runtime/src/kernel/loader-adapter.mjs
    - stallforge-monorepo/packages/runtime/src/host/network.mjs
    - stallforge-monorepo/packages/plugin-sdk/src/host-fake.mjs
    - stallforge-monorepo/packages/runtime/test/host/dispatch.test.mjs
    - stallforge-monorepo/packages/runtime/test/host/network.test.mjs
    - stallforge-monorepo/packages/plugin-sdk/test/composition-fake.test.mjs
    - stallforge-monorepo/packages/plugin-sdk/test/host-areas.test.mjs
    - stallforge-monorepo/packages/runtime/docs/host-areas.md

key-decisions:
  - "Channel routing: a call with no channel and no named provider goes to the first claimant in plugin list order; the getStatus input is not changed (owner, RFC 0016 point 1 option a)"
  - "Channel routing: unscoped claims answer any channel nobody claims exactly; an unserved channel answers not_found from the host; a named provider must be an exact or unscoped claimant for the input channel (owner, RFC 0016 points 2-5)"
  - "Secrets: placeholders are filled in header values only; body and URL placeholders go out as literal text with no error or log; host docs state untrusted text must never go into a header value (no header-name allow-list, no value-shape rule) (owner, RFC 0015)"
  - "Mail-transport scan profile (RFC 0014, Task 3) deferred by the owner; nothing built or claimed"

patterns-established:
  - "Channel-scoped slot claimants: one claim per channel with scope_value, or one unscoped claim for every channel"

requirements-completed: []

coverage:
  - id: D1
    description: "slots.call on the notification slot routes on input.channel on the real host (stub loader and real kernel bridge)"
    verification:
      - kind: unit
        ref: "packages/runtime/test/host/dispatch.test.mjs#unmatched channel returns not_found / named provider reaches a non-first claimant"
        status: pass
      - kind: integration
        ref: "packages/runtime/test/host/channel-routing.test.mjs"
        status: pass
    human_judgment: false
  - id: D2
    description: "The test kit fake host routes channel-scoped slot calls the same way"
    verification:
      - kind: unit
        ref: "packages/plugin-sdk/test/composition-fake.test.mjs#fake host: *"
        status: pass
    human_judgment: false
  - id: D3
    description: "Secret placeholders filled in request headers only; body and URL unchanged; answers redacted; refusal codes unchanged (host static and dynamic paths, test kit)"
    verification:
      - kind: integration
        ref: "packages/runtime/test/host/network-secret-headers.test.mjs"
        status: pass
      - kind: unit
        ref: "packages/plugin-sdk/test/host-areas.test.mjs#network.fetch: a placeholder in the url is sent unchanged, only headers are filled"
        status: pass
    human_judgment: false

duration: 50min
completed: 2026-12-07
status: complete
---

# Phase 6 Plan 19: Host support for email providers (channel routing, header-only secrets) Summary

**`slots.call` on the notification slot now routes on `input.channel` (exact claim first, then unscoped, else `not_found`), and `network.fetch` fills `{{secret.NAME}}` in request headers only, on the real host and the test kit.**

## Performance

- **Duration:** about 50 min for the code run (the RFC draft run earlier the same day took about 15 min)
- **Completed:** 2026-12-07
- **Tasks:** 2 of 2 required tasks; Task 3 (optional) deferred by the owner
- **Files modified:** 14 in the monorepo (plus the two RFC files created in the draft run)

## Accomplishments

- RFC 0016 and RFC 0015 drafted, owner answers recorded, marked accepted (2026-12-07) in their own commits.
- Channel routing: `loader.claimants(slot, scopeValue)` in the kernel bridge ranks exact `scope_value` claimants before unscoped ones and drops claims for other channels. `createSlotsArea` passes `input.channel` only for slots whose registry scope is `channel` and accepts a named provider when it is one of the claimants. The fake host mirrors this.
- Header-only secrets: the body line in `network.mjs` (covering both the declared-domain and the dynamic pinned path) and in the fake host's `networkFetch` passes the body as given. The header loop, refusal codes and answer redaction are unchanged.
- Docs: "Channel routing" and "Secrets in requests" sections in `packages/runtime/docs/host-areas.md`, including the owner's rule that untrusted text never goes into a header value. Changeset `.changeset/host-provider-support.md` (contracts, plugin-sdk, runtime patch).

## Task Commits

Draft run (before this run's ledger base, listed for completeness):
- `0fe6f79` docs(contracts): add draft rfc for channel-scoped slot routing
- `0f3c317` docs(contracts): add draft rfc for header-only secret placeholders

This run (measured: 4 commits from `36b79c3`):
1. `2e435f0` docs(contracts): accept the rfc for channel-scoped slot routing
2. `f1dd4f4` docs(contracts): accept the rfc for header-only secret placeholders
3. `5448ef1` feat(runtime): route channel-scoped slot calls on input.channel (Task 1, tests and code together)
4. `95af220` feat(runtime): fill secret placeholders in request headers only (Task 2, tests and code together)

All commits are SSH-signed with a DCO sign-off and pushed to `active-dev`. The database-postgres bundle hash did not change (rebuilt and compared with the pin tool), so no re-pin commit was needed.

## TDD evidence

- Task 1 red: before the code change, 4 new dispatch tests, 3 real-kernel cases and 4 fake-host cases failed; for example the real kernel answered `actual: 'any-notify'` where `expected: 'email-notify'`. The "slot without channel scope gets no scope value" dispatch test and two fake-host cases passed before the change because they pin behavior that already held; they guard it now.
- Task 2 red: 5 tests failed on body filling, for example `actual: '{"k":"sec_8f3a1c9d2b7e4f60"}'`, `expected: '{"k":"{{secret.api_key}}"}'`. URL cases passed before the change (URLs were never filled) and now guard that rule.

## Verification results

- Task 1 verify: dispatch, channel-routing, composition-fake and two-tenant e2e files: 29 pass, 0 fail, 1 skipped (two-tenant PostgreSQL variant, `PG_PLUGIN_BUNDLE` not set); `check:boundaries` passed. Re-run after commit for the tracer gate: same result.
- Task 2 verify: network-secret-headers, network, kernel-host, host-areas, conformance: 62 of 62 pass (kernel-host and conformance header-placeholder tests unmodified); `check:deps` passed.
- `npm run test:contract`, `test:route-policy`, `test:import-boundary`, `plan-ids:check`, `docs:check`, `lint`, `typecheck`, runtime `check:boundaries` and `check:deps`: all exit 0.
- `npm test -w @stallforge/contracts`: 355 of 355. `npm test -w @stallforge/plugin-sdk`: 239 of 239. `npm test -w @stallforge/runtime`: 843 pass, 0 fail, 159 skipped (all need PostgreSQL: 148 `PG_PLUGIN_BUNDLE`, 8 `PG_PLUGIN_BUNDLE, PG_TEST_URL`, 1 `PG_TEST_POOLED_URL`, 2 need the postgres group runner).
- Plugin tests: notification-local 5 of 5, tax-manual 23 of 23.
- `npm run freeze:check`: READY TO FREEZE; warnings are pre-existing (open owner actions; postgres-runtime step not run without `PG_TEST_URL` / `PG_PLUGIN_BUNDLE`); plugin-pin PASS.
- `npm run ci:local`: `passed=13 failed=0 not-run=0` (actionlint, zizmor, biome, sweep preflight, act lint, typecheck, unit, contract, route-policy, import-boundary, conformance-sqlite, conformance-pg18, sweep leak-check). The PostgreSQL 18 conformance ran inside act; the local runtime suite's PostgreSQL tests above stay skipped because no local PostgreSQL bundle or URL is set.

## Deviations from Plan

1. **[Rule 1 - Comment accuracy] Fake host body-check comment.** The comment above the JSON body check in `host-fake.mjs` said the check runs "before the placeholders are filled in", which is no longer true. It now reads "A body that is JSON is held to the money and date rules." One comment line next to the assigned body line; no code change. Commit `95af220`.
2. **Extra test coverage beyond the plan skeleton.** `network-secret-headers.test.mjs` also covers one call with the placeholder in header, body and URL together, error text never holding the value, and the dynamic (pinned) path, since plan 06-18 added that path and it shares the body line. `channel-routing.test.mjs` also covers the named-provider-must-serve-the-channel rule and the no-channel list-order rule the owner accepted.
3. **Commit split.** The plan's RED/GREEN steps were done locally (red runs recorded above); each task landed as one commit with its tests, matching the project rule of one logical change per commit that builds on its own.
4. **Fake host, no channel and no provider.** The fake host keeps its previous preference (the unscoped claim, else the first claim for the slot) where the real host uses plugin list order. This only differs when a slot has both scoped and unscoped claims and the call carries no channel and no provider; no test or plugin relies on it.

## Deferred

- Task 3 (mail-transport scan profile, RFC 0014): deferred by the owner. No file was created or changed for it and nothing is claimed.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. Threat dispositions:

| Threat | Disposition | Where |
|--------|-------------|-------|
| T-06-323 secret filled into body or URL | mitigated | `network.mjs` and `host-fake.mjs` body lines; `network-secret-headers.test.mjs`, `host-areas.test.mjs` |
| T-06-324 secret in a header to an approved domain | accepted | documented in `host-areas.md` "Secrets in requests" (guardrail, not a sandbox; untrusted text never in a header value) |
| T-06-325 profile on an unpinned plugin | not applicable | Task 3 deferred |
| T-06-326 import allowance abuse | not applicable | Task 3 deferred |
| T-06-327 notification routed to the wrong provider | mitigated | `loader-adapter.mjs`, `dispatch.mjs`, `host-fake.mjs`; `dispatch.test.mjs`, `channel-routing.test.mjs`, `composition-fake.test.mjs` |
| T-06-99 secret echoed in answer, log or error | mitigated | redaction untouched; tests assert `[redacted]` answers and no value in refusal error text |

## Self-Check: PASSED

All five created files exist; all six commits (two draft, two acceptance, two task) are ancestors of HEAD; both RFCs read `Status: accepted`; the monorepo working tree is clean and `active-dev` matches `origin/active-dev`.
