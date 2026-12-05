# Plan 03-03 Summary

**Completed:** 2026-12-02
**Status:** done (committed and pushed on active-dev; not published)

## Built

Plugin SDK 0.2.0: `HOST_LIMITS` / `createGuard`, host-contract helpers, fake-host guard + `callRoute`/`state`, bundle `scan` wired into `loadPlugin`, host conformance suite (10 groups) with testkit adapter, subpath exports, types, CI matrix on Node 26.13.0 and 24.15.0. Contracts `public-surface.json` gained `sdk:subpath.*` entries.

## Red then green

- Host-contract / guard group: modules missing first, then green.
- Scan tests: red then green; loader refuse-before-claim test added.
- Full conformance: green after replacing core/io stubs (35+ cases).
- Surface subpath test after exports land; `surface:write` / `surface:check` green.

## Changes to drafted code / fixtures

- Hello manifest compare ignores `sdk`; asserts `sdkSatisfies` against `SDK_VERSION`.
- Fixtures hello and fake-payment: `sdk` `^0.2.0`.
- `host-areas` manifests `sub-b` and `thrower`: added `audit:write` (scan saw `audit.record`).
- Lifecycle: forbidden `node:fs` refused with `precondition_failed` before exclusive slot claim.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids / surface | pass | (suite) |
| npm test | 155 pass | 155 pass |

## NOT RUN

- npm publish of 0.2.0 (owner gate later).
- Remote CI (needs `CROSS_REPO_READ_TOKEN` on plugin-sdk for contracts checkout).

## Open owner actions

- Publish `@stallforge/plugin-sdk@0.2.0` when ready (trusted publishing).
- Ensure `CROSS_REPO_READ_TOKEN` on `stallforge/plugin-sdk` for CI sibling checkout.
