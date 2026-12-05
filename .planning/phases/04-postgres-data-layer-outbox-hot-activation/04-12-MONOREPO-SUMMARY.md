# 04-12 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: root `scripts/`, `freeze/`, `test/`, `packages/runtime/image-plugins.json`. No npm publish. Unrelated dirty files left alone (none at finish).

## Scaffold assumptions

| Assumption | Result |
|---|---|
| 04-01..04-11 cutover, outbox, hot activation, PG conformance, CI | match (head `15d5b84`) |
| Monorepo delta: no `repos.json` / version groups; Changesets | applied |
| database-postgres stays private; not published | match (`private: true`, 0.1.0) |
| Publishing via release workflow only (contracts, plugin-sdk, cli) | OWNER-ACTIONS steps 14–18 already present; postgres section does not ask for plugin npm publish |
| Owner checkpoints stay open | second vendor + RLS default NOT RUN / waiting |

## Built

- Extended `scripts/freeze-check.mjs` / `test/freeze-check.test.mjs`:
  - `checkPluginPin` (image pin vs `print-hash`; parses `sha256` line, ignores `bytes`)
  - `checkSecondVendor` (result or ≥40-char waiver; gates file read-only)
  - `checkPostgresRuntimeScripts` / `checkPostgresReleaseOwnerActions`
  - Monorepo owner keys: only `rls_default_decided` plus string vendor keys (no `database_postgres_first_publish_done`, no seven-repo / polyrepo version-group checks)
- `freeze/OWNER-ACTIONS.md`: section "Steps added by the PostgreSQL release" (second vendor, RLS default, image pin; database-postgres stays private)
- `packages/runtime/image-plugins.json`: pin for `database-postgres` matching local bundle hash

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `044dcb8` | feat: add postgres release freeze checks |

Head before: `15d5b84`. Last SHA: `044dcb8` (pushed `active-dev`).

## Monorepo / publishing deltas

- Dropped polyrepo seven-repository and platform/plugins/runtime version-group freeze checks (Changesets + one git root)
- No per-repo publish / pin-links / trusted publisher for database-postgres
- Package list for publish remains contracts, plugin-sdk, cli
- Mutations: shortening waiver length and neutering pin compare each failed the matching test; both restored

## Final freeze-check

Command: `node scripts/freeze-check.mjs --skip-tests` (also `--json`). Exit **1** (second-vendor fail). Name-gate blocked. No other FAIL.

```
PASS     contract-files-listed / sdk-surface-current / slot suites / shapes / brand / plan-ids
NOT_RUN  no-breaking-change-since-release; tests; runtime-checks; conformance-both-hosts; postgres-runtime
PASS     no-shape-pending / lockstep 0.4.0 / lockstep-groups / ci-matrix / links-pinned
BLOCKED  name-gate: register npm scope or owner waiver
PASS     private-packages
WARN     money-gate: provisional; human spot-check open
WARN     owner-actions / phase-owner-actions / postgres-release-owner-actions (open keys)
FAIL     second-vendor: neither result nor waiver set
PASS     plugin-pin: database-postgres hash matches the image pin
PASS     workspace-artifacts
```

JSON counts (`--skip-tests`): 15 pass, 5 not_run, 1 blocked, 4 warn, 1 fail.

## Name gate / money spot-check

Record only (assistant did not edit `freeze/owner-gates.json`):

| Gate | State |
|---|---|
| name-gate | BLOCKED — `npm_scope_registered: false`, `owner_waiver: null` |
| money-gate | WARN — provisional; `money_spot_check.done: false` |
| private packages | all publishable packages `private: true`; database-postgres private |
| owner-gates.json sha256 | `fa282682819a193252d6a77d456935a362a541bb4f315740595060c5e49c4e89` (unchanged) |

## Package list / dry-run (no publish)

| Package | Version | Pack files | Unpacked | Sensitive hits | Publish |
|---|---|---|---|---|---|
| `@stallforge/contracts` | 0.4.0 | 84 | 463.5 kB | none | skipped (private; forbidden) |
| `@stallforge/plugin-sdk` | 0.4.0 | 27 | 115.7 kB | none | skipped |
| `@stallforge/cli` | 0.2.0 | 31 | 41.6 kB | none | skipped |

database-postgres not packed for publish (stays private; image-bundled). Registry today still shows contracts/sdk 0.3.0 and cli 0.1.0 (old polyrepo). First monorepo publish awaits owner trusted publishers + `RELEASE_ENABLED`.

## Image pin

- Bundle hash: `a3023e53b5525e5feeacd68b8c766de20a424c46c51902ec61a5b362a6d89bab`
- `packages/runtime/image-plugins.json` entry matches

## Evidence figures (from prior monorepo plans; not re-run this close)

| Item | Source | Value |
|---|---|---|
| Host conformance PG vs SQLite | 04-11 | 36 cases, 0 skipped |
| Crash matrix / soak / two-tenant / swap | 04-08..04-11 CI + suites | exercised in earlier plans; full 300s soak / RLS re-measure NOT RUN this session |
| RLS default | owner checkpoint | waiting (default remains on in schema; no change) |
| Second managed vendor probe | 04-09 | NOT RUN / waiting |
| N+1 previous tag | 04-11 | no previous tag |

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| freeze unit tests | 21 pass | 21 pass |
| plan-ids / brand / biome (touched files) | pass | — |
| freeze `--skip-tests` | exit 1 (second-vendor); name blocked | — |
| Mutations (waiver length / pin compare) | failed as expected; restored | — |

## NOT RUN / NOT DONE (owner checkpoints waiting)

- Second managed vendor probe or recorded waiver (`second_vendor_result` / `second_vendor_waiver`)
- RLS default decision (`rls_default_decided`)
- Name gate (npm scope registration or owner waiver)
- Money spot-check ≥10 vectors
- Package list approval, trusted publishers, `RELEASE_ENABLED`, first monorepo workflow publish
- Full freeze without `--skip-tests` (package + runtime suites inside freeze)
- Full `scripts/ci-local.sh` / `act`
- npm publish / tag (forbidden)
- PostgreSQL 16 / 19 local (nightly only)

## Facts for the reader

| Item | Value |
|---|---|
| Freeze exit | 1 (fail: second-vendor; blocked: name-gate) |
| Monorepo package versions | contracts/sdk 0.4.0, cli 0.2.0, template 0.1.0, runtime 0.1.0, database-postgres 0.1.0 (all private) |
| Plugin pin | pass |
| Head before | `15d5b84` |
| Next | 04.1-01 |
| Owner checkpoints | open — second vendor, RLS default, name, money, publish gates |
