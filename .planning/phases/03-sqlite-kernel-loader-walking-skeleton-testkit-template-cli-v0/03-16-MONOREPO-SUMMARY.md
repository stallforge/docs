# 03-16 MONOREPO-SUMMARY

Built: 2026-12-05  
Commit on `active-dev`: `7923675`. Head: `7923675`. Paths: root `scripts/`, `freeze/`, `test/`. Git at monorepo root. No npm publish.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Task 1 release/pin-links | replaced by Changesets + workspace links (no `file:` in package.json) |
| Freeze over monorepo root | match; `npm run freeze:check` |
| Publish job | disabled behind `vars.RELEASE_ENABLED`; no `NPM_TOKEN` in workflows |
| Package versions | left at contracts/sdk 0.4.0, cli 0.2.0, template 0.1.0, runtime 0.1.0 (Changesets) |
| Packages stay `private: true` | match until name gate / owner publish |
| No new npm packages | match |

## Built

- `scripts/slot-shape-report.mjs` + `test/slot-shape-report.test.mjs`
- Extended `scripts/freeze-check.mjs` / `test/freeze-check.test.mjs`:
  - slot-shapes-sync, slot-suites-generator
  - package tests (contracts, plugin-sdk, runtime, cli, template) + freeze unit tests
  - runtime `check:all`, conformance both hosts
  - `no-shape-pending` (20 slots, none pending)
  - lockstep (contracts/sdk/surface) + lockstep-groups (platform 0.4.0, tools 0.2.0)
  - root CI matrix (Node 26.13.0 + 24.15.0 + version assert)
  - links-pinned (no `file:` on publishable packages)
  - phase-owner-actions keys: `package_list_approved`, `trusted_publishing_configured`, `first_monorepo_publish_done`, `release_enabled_set`
- `freeze/OWNER-ACTIONS.md`: monorepo first-release steps 14–18 (package list, dry-run, trusted publishers, `RELEASE_ENABLED`, workflow publish)

## Monorepo / Testing deltas

- No per-repo release script / pin-links tool; Changesets + workspace versions
- Freeze runs once at root (not six repositories)
- Owner checkpoint collapsed: private packages, pack dry-run shown, `npm publish --dry-run` (skipped: marked private); no actual publish
- Test-resources / sweeper not needed for this plan's pure freeze units; conformance reused existing suite

## Final freeze-check

Command: `node scripts/freeze-check.mjs` (also `--json`). Exit **2** (name-gate blocked). No FAIL.

```
PASS     contract-files-listed
PASS     sdk-surface-current
NOT_RUN  no-breaking-change-since-release: no release to compare with
PASS     slot-suites: 20 slots, 20 suite files
PASS     slot-shapes-sync
PASS     slot-suites-generator
PASS     brand-check / plan-ids
PASS     tests-contracts / tests-plugin-sdk / tests-runtime / tests-cli / tests-plugin-template / tests-freeze
PASS     runtime-checks / conformance-both-hosts
PASS     no-shape-pending: 20 slots, none pending
PASS     lockstep-versions: all at 0.4.0
PASS     lockstep-groups: platform 0.4.0, tools 0.2.0
PASS     ci-matrix: root workflow Node 26.13.0 and 24.15.0 with assert
PASS     links-pinned
BLOCKED  name-gate: register npm scope or owner waiver
PASS     private-packages: every package is private
WARN     money-gate: provisional; human spot-check open before 1.0
WARN     owner-actions: all six existing keys still open
WARN     phase-owner-actions: four phase keys open
PASS     workspace-artifacts
```

`--skip-tests` also exits 2, prints `tests NOT RUN`, never `READY TO FREEZE`.

JSON counts: 22 pass, 1 not_run, 1 blocked, 3 warn, 0 fail.

## Name gate / money spot-check

Record only (assistant did not edit `freeze/owner-gates.json`):

| Gate | State |
|---|---|
| name-gate | BLOCKED — `npm_scope_registered: false`, `owner_waiver: null` |
| money-gate | WARN — provisional; `money_spot_check.done: false` |
| private packages | all five packages `private: true` |

## Package list / dry-run (no publish)

| Package | Version | Pack files | Sensitive hits | `npm publish --dry-run` |
|---|---|---|---|---|
| `@stallforge/contracts` | 0.4.0 | 79 | none | skipped (private) |
| `@stallforge/plugin-sdk` | 0.4.0 | 27 | none | skipped (private) |
| `@stallforge/cli` | 0.2.0 | 31 | none | skipped (private) |

plugin-template not published; runtime is GHCR image only. Registry today still shows contracts/sdk 0.3.0 and cli 0.1.0 (old polyrepo). First monorepo versions await owner: contracts/sdk 0.4.0, cli 0.2.0 via Changesets after trusted publishers + `RELEASE_ENABLED`.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| freeze unit tests | 18 pass | 18 pass |
| contracts `npm test` | pass (in freeze) | 250 pass |
| cli `npm test` | pass (in freeze) | 51 pass |
| full freeze | exit 2, no FAIL | — |
| slot-shape-report | exit 0, 20 ok | — |
| runtime `check:deps` | 8 packages | — |
| conformance | 36 cases, 0 skipped, both hosts | — |
| lint / typecheck / brand / plan-ids | pass | — |

## NOT RUN / NOT DONE

- Actual `npm publish` / Changesets publish (forbidden; publish job disabled)
- Contributor loop from registry (monorepo packages not published yet; remain private)
- `changeset status` (no local `main` divergence ref)
- `scripts/ci-local.sh` / full `act` gate (dirty local edits on `ci-local.sh` / related files left unstaged; not claimed)
- Remote CI evidence for this head (after push)
- Container smoke re-run in this plan (green in 03-15; not re-executed here)
- Owner: name waiver/scope, money spot-check ≥10 vectors, package list approval, trusted publisher re-point, `RELEASE_ENABLED`, first workflow publish, archive old repos

## Facts for the reader

| Item | Value |
|---|---|
| Freeze exit | 2 (blocked: name-gate; warn: money + owner actions) |
| Monorepo package versions | contracts/sdk 0.4.0, cli 0.2.0, template 0.1.0, runtime 0.1.0 (all private) |
| Slot shapes pending | 0 of 20 |
| Conformance | 36 cases, 0 skipped |
| Dep allow-list | 8 packages |
| Image pin | `26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072` |
| Next | 04-01 |
