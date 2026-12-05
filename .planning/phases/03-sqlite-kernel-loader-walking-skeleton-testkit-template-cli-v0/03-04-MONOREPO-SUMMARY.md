# 03-04 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `670771f` (cache tracer), `bb7680d` (batch A shapes), `ec5276f` (remaining shapes), `855be52` (manifest required), `8f8d962` (exports/scripts/changelog). Head after plan: `8f8d962`.

## Built

- `packages/contracts/schemas/slot-shape.schema.json`
- `packages/contracts/src/slot-shapes/{fields,cases,index}.mjs`
- `packages/contracts/tools/slot-shapes-sync.mjs`
- `packages/contracts/slot-shapes/*.json` (20 shapes)
- Generated `packages/contracts/specs/slot-*.md` for all 20 slots; `slots.json` handlers filled; non-payment contract_version `0.2.0`, payment stays `0.1.0`
- Optional manifest field `required` (schema, types, normalize, fixtures)
- Export `./slot-shapes/*`, files list, scripts `slot-shapes:check` / `slot-shapes:write`
- Changelog under Unreleased (package version left at 0.4.0)
- `biome.json` excludes `**/specs/slot-*.md` so generated tables are not reformatted away from sync

## Red then green

- Task 1: `ERR_MODULE_NOT_FOUND` for `cases.mjs`; then slot-shapes + surface-diff green; sync `--check --allow-missing` green
- Task 2: `slot-shapes-all` red (`database has no shape file`); then green with batch B still pending (1 skip)
- Task 3: PENDING emptied → red (`fulfillment has no shape file`); then full suite 247→250 green; strict sync check green
- Task 4: `unknown field "required"` red; then manifest-required + existing manifest tests green
- Task 5: exports/scripts/changelog; full verify green on Node 26.13.0 and 24.15.0

## Mutations

Not separately recorded beyond red-then-green. Shape data was not weakened; `checkShape` left as drafted.

## Data literal spot-checks

- media-transform GIF base64 `R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7` decodes starting with `GIF89a` (true)
- backup-destination `checksum_sha256` = `2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824` = sha256 of bytes of `hello` (true); `aGVsbG8=` decodes to `hello`

## Changes to drafted code / monorepo deltas

- Paths mapped to `packages/contracts`; git at monorepo root
- Package version left at `0.4.0` (Changesets); no `## 0.2.0` package section
- Changelog notes under Unreleased; migration note says raise sdk range to the current SDK (not plan’s `^0.2.0`)
- Fixture sdk ranges: `^0.4.0` (hello already was; postgres and kitchen-sink updated); kitchen-sink gained `"required": false`
- `manifest-required.test.mjs` asserts `^0.4.0`, not plan’s `^0.2.0`
- Skipped per-package `.github/workflows/ci.yml`; root CI already runs brand/plan-ids and workspace tests (which exercise sync via `slot-shapes-all`). Explicit root `slot-shapes:check` step deferred (covered by tests)
- Biome: exclude generated `specs/slot-*.md` so sync check stays stable
- Stripped `UNTESTED DRAFT` after green; Biome format reflow on JSON OK

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids / surface | pass | (suite) |
| npm test -w @stallforge/contracts | 250 pass | 250 pass |
| slot-shapes:check | pass | pass |
| surface-diff `--base auto` | not run: no release to compare with | — |
| `scripts/ci-local.sh` | biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN | — |

## NOT RUN

- actionlint, zizmor, act
- Docker / sweep containers, volumes, networks
- Explicit root CI step for `slot-shapes:check` (deferred; suite covers it)

## Owner blockers (known, not stopped)

- Name gate (product name final)
- Money spot-check
