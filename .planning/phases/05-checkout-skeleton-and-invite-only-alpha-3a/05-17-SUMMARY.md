---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 17
subsystem: payments
tags: [webhooks, replay-protection, idempotency, sdk, host-areas, manifest]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: inbound events table and createInboundEvents, numbers host area wiring pattern, states area null-capability handling
provides:
  - SDK method sdk.inbound.once({ event_id }) with manifest capability inbound:use
  - runtime host area createInboundArea({ inbound }) wired beside numbers in kernel services
  - fake host (test kit) inbound case giving the same answers as the real host
  - RFC 0008 for the inbound events area
  - docs/checkout-races.md started with the Once-Only Inbound Events section
affects: [payment provider plugins, controllable provider fixture, signed-webhook tests, real provider plugin]

actuals:
  tokens: 8500
  tasks: 1
  commits: 3

plan_head_before: 584d4ff068793764a2d106d605e697e0487a3301
plan_head_after: 9b8f50de38211df04b47781ce490ad93b0d7a7cb

tech-stack:
  added: []
  patterns:
    - a plugin-facing host area takes the caller name from the host and prefixes the stored source (`plugin:<name>`)
    - a write-capable SDK area gets a declared capability, never the null-capability case

key-files:
  created:
    - packages/contracts/rfc/0008-inbound-events.md
    - packages/runtime/src/host/inbound.mjs
    - packages/runtime/test/host/inbound.test.mjs
    - packages/plugin-sdk/test/inbound.test.mjs
    - .changeset/inbound-events-area.md
    - docs/checkout-races.md
  modified:
    - packages/contracts/public-surface.json
    - packages/contracts/schemas/plugin-manifest.schema.json
    - packages/contracts/types/manifest.d.ts
    - packages/contracts/test/manifest.test.mjs
    - packages/plugin-sdk/src/facade.mjs
    - packages/plugin-sdk/src/host-fake.mjs
    - packages/plugin-sdk/src/surface.mjs
    - packages/plugin-sdk/types/sdk.d.ts
    - packages/runtime/src/kernel/services.mjs
    - packages/runtime/test/kernel/services.test.mjs
    - packages/runtime/docs/idempotency-numbers-limits.md
    - docs/start-here.md
    - docs/slots/payment.md

key-decisions:
  - "sdk.inbound.once needs the declared capability inbound:use; no null-capability special case"
  - "The stored source is always plugin:<caller name>; the input may hold only event_id (1 to 200 characters)"
  - "On first: false a provider plugin checks its own table before acknowledging, so a delivery whose first attempt stopped before committing is still applied once"

patterns-established:
  - "Host areas that write on a plugin's behalf derive identity from the host call, never from input"

requirements-completed: [SEC-03]

coverage:
  - id: D1
    description: First claim answers first true, later claims first false, per plugin and store
    requirement: SEC-03
    verification:
      - kind: unit
        ref: packages/runtime/test/host/inbound.test.mjs#the first claim wins and later claims lose
        status: pass
      - kind: unit
        ref: packages/plugin-sdk/test/inbound.test.mjs#once claims an event a single time over the loopback transport
        status: pass
    human_judgment: false
  - id: D2
    description: Two plugins and two stores with the same event id do not collide; source key starts with plugin:
    requirement: SEC-03
    verification:
      - kind: unit
        ref: packages/runtime/test/host/inbound.test.mjs#two plugins using one event id do not collide
        status: pass
      - kind: unit
        ref: packages/runtime/test/host/inbound.test.mjs#two stores using one event id do not collide
        status: pass
      - kind: unit
        ref: packages/runtime/test/host/inbound.test.mjs#the source is always plugin:<caller>, so input cannot name another source
        status: pass
    human_judgment: false
  - id: D3
    description: 20 parallel first claims give exactly one winner (SQLite, PostgreSQL 18 and fake host)
    requirement: SEC-03
    verification:
      - kind: integration
        ref: packages/runtime/test/host/inbound.test.mjs#20 parallel first claims give exactly one winner
        status: pass
      - kind: unit
        ref: packages/plugin-sdk/test/inbound.test.mjs#20 parallel first claims give exactly one winner in the fake host
        status: pass
    human_judgment: false
  - id: D4
    description: Without inbound:use the call is capability_denied in the real host, fake host, facade and scanner
    requirement: SEC-03
    verification:
      - kind: unit
        ref: packages/runtime/test/host/inbound.test.mjs#the real host routes inbound.once and refuses a plugin without inbound:use
        status: pass
      - kind: unit
        ref: packages/plugin-sdk/test/inbound.test.mjs#without inbound:use the call is denied in the facade and the fake host, and audited
        status: pass
      - kind: unit
        ref: packages/plugin-sdk/test/inbound.test.mjs#the scanner demands inbound:use for sdk.inbound.once and accepts it when declared
        status: pass
    human_judgment: false
  - id: D5
    description: Bad event ids and shapes are bad_input
    requirement: SEC-03
    verification:
      - kind: unit
        ref: packages/runtime/test/host/inbound.test.mjs#bad event ids and bad shapes are bad_input, other methods do not exist
        status: pass
    human_judgment: false

duration: 50min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 17: Once-Only Inbound Events Host Area Summary

**Plugins can now claim a provider event exactly once per plugin and store through `sdk.inbound.once({ event_id })`, guarded by the new `inbound:use` capability and backed by the host's inbound events unique key; the fake host answers the same way.**

## Performance

- **Duration:** about 50 min
- **Completed:** 2026-12-06
- **Tasks:** 1 (three commits, as the plan slices them)
- **Files modified:** 19 (428 insertions, 5 deletions)

## Accomplishments

- `createInboundArea({ inbound })` in `packages/runtime/src/host/inbound.mjs` validates one input object holding only `event_id` (1 to 200 characters) and claims under `plugin:<caller>`; the scope comes from the inbound instance. Wired beside `numbers` in the `areas` option of `kernel/services.mjs`.
- `inbound.once` → `inbound:use` in the facade method table, so the facade, real host, fake host and scanner all enforce it through the existing `METHODS` path (no special case).
- `inbound:use` added to the manifest schema enum and the `Capability` type, with a contracts test; `Sdk.inbound` type and surface entry added; contracts file hashes and SDK surface entries regenerated.
- Fake host keeps a `[tenant, store, plugin, event_id]` set with a synchronous check-and-add, so 20 parallel calls give one winner.
- RFC 0008, a minor changeset for contracts and plugin-sdk, the runtime doc line updated, and `docs/checkout-races.md` started (linked from Start here and the payment slot page).

## Task Commits

1. **Task 1: Inbound events host area and SDK method**
   - `02a0a14` docs(contracts): add the inbound events proposal
   - `9d26a20` feat(runtime): expose once-only inbound events to plugins
   - `9b8f50d` docs: start the checkout resilience page

All three commits are SSH-signed (good signature) with a DCO sign-off. A fixup to the RFC's migration note was autosquashed into `02a0a14` before pushing. Pushed `584d4ff..9b8f50d` to `origin/active-dev`.

## TDD

- RED: the runtime test failed on the missing `src/host/inbound.mjs` module; the SDK test ran 7 of 7 failing before any implementation.
- GREEN: 18/18 across the new tests, the services test and the existing inbound idempotency test, with PostgreSQL 18 included (0 skipped).

## Deviations from Plan

1. **[Rule 2 - correctness] Docs and RFC guidance on `first: false`.** Returning straight away on `first: false` would lose an event whose first delivery stopped between the claim and the plugin's `row_absent` batch. The page and the RFC say the plugin checks its own table first and still applies a missing change (the `row_absent` precondition keeps it once-only).
2. **[Rule 2] Contracts test for the schema change:** added `inbound:use is a valid capability and a look-alike is refused` to `packages/contracts/test/manifest.test.mjs` (not listed in the plan's files).
3. **SDK surface sync:** the plan named only `surface:write -w @stallforge/contracts` (file hashes). The SDK method entry also needed `surface:write -w @stallforge/plugin-sdk`, which writes the SDK entries into `public-surface.json`; both checks pass.
4. **No change to `scan.mjs` and `host/index.mjs`:** both already read capabilities from `METHODS`, so adding the `inbound.once` entry was enough. The scanner behavior is proven by test.
5. **`undefined` as an event id over the transport** fails with `not_plain` in the plain-data check before the host sees it (existing behavior), so the fake-host test leaves it out; the runtime area test still covers it as `bad_input`.
6. **Extra files:** `packages/runtime/test/kernel/services.test.mjs` (asserts the area is wired), `packages/runtime/docs/idempotency-numbers-limits.md` (removed "until an SDK area exists"), `docs/start-here.md` and `docs/slots/payment.md` (links to the new page).

## Verification

| Command | Result |
| --- | --- |
| Plan verify: `node --test` on both inbound test files | 14/14 pass, 0 skipped (PostgreSQL 18 env set) |
| `npm run surface:check -w @stallforge/contracts` and `-w @stallforge/plugin-sdk` | pass |
| `npm run test:contract` | pass (223 and 51) |
| `npm run lint` / `npm run typecheck` | pass |
| `npm run plan-ids:check` / `npm run brand:check` | pass |
| `npm run test:route-policy` / `npm run test:import-boundary` | pass |
| Root tests and every workspace except runtime | all pass (contracts 339, plugin-sdk 221, orders 148, cli 52, database-postgres 121, others green) |
| `npm test -w @stallforge/runtime` (concurrent) | 969 pass, 4 skipped, 5 failed: PostgreSQL e2e (inventory race, orders core, read model, shipping, tax) under concurrent load |
| e2e set serially (`test/kernel/process.test.mjs test/e2e/*.e2e.test.mjs`, `--test-concurrency=1 --test-force-exit`) | 19/19 pass, 0 skipped |
| `npm run docs:check` | new page clean; only pre-existing findings remain (links out of the docs folder, `media.md` orphan) |
| `test:conformance-pg` | NOT RUN (known exit hang) |
| `scripts/ci-local.sh` | NOT RUN |
| Hosted CI | NOT RUN |

The `database-postgres` bundle was not rebuilt, so the image pin in `packages/runtime/image-plugins.json` did not change.

## Known Stubs

None.

## Threat Flags

None. The new surface matches the plan's threat register: the source is host-derived (`plugin:<caller>`), the scope comes from the request, the capability is declared, and ids are limited to 200 characters.

## Self-Check: PASSED

- Created files exist: `packages/contracts/rfc/0008-inbound-events.md`, `packages/runtime/src/host/inbound.mjs`, both inbound tests, `.changeset/inbound-events-area.md`, `docs/checkout-races.md`.
- Commits `02a0a14`, `9d26a20`, `9b8f50d` are on `active-dev` and `origin/active-dev`.
- No plan, phase or requirement numbers in the monorepo; no new dependency.
