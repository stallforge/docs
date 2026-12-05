# Plan 03-04 Summary

**Completed:** 2026-12-02
**Status:** done (committed and pushed on active-dev; not tagged or published)

## Built

Contracts 0.2.0 slot shapes for all 20 slots: `schemas/slot-shape.schema.json`, `src/slot-shapes/` (notation, cases, check/compile), `tools/slot-shapes-sync.mjs` (writes `slots.json` handlers and `specs/slot-*.md`), `slot-shapes/*.json`, optional manifest field `required`, CI `slot-shapes:check`, surface list updated. Payment stays at contract version 0.1.0 with `hand_cases: ["handleWebhook"]`; the other 19 slots are at 0.2.0.

## Red then green

- Task 1: `slot-shapes.test.mjs` failed before modules/cache shape; green after sync + surface.
- Task 2: `slot-shapes-all.test.mjs` failed on missing `database` shape; green after batch A.
- Task 3: emptied `PENDING` first — failed naming missing shapes (e.g. fulfillment); green after batch B and strict sync.
- Task 4: `manifest-required.test.mjs` failed on unknown field `required`; green after schema/normalize/fixtures.

## Changes to drafted code

- `biome.json`: exclude `specs/slot-*.md` from the formatter. Biome was padding markdown tables after sync write, which made `--check` report the generated specs as out of date. Sync still owns the exact bytes of those files.
- Payment generated spec keeps every prior handler name, rule fact and error code from the hand-written text; one extra rule covers declined-as-result.

## Data literals checked

- media-transform GIF base64 `R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7` decodes to bytes starting with `GIF89a`.
- backup-destination checksum `2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824` equals SHA-256 of the five bytes of `hello`.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | (same tree) |
| `npm test` | 259 pass | 259 pass |
| `npm run slot-shapes:check` | pass | pass |
| `surface-files --check` | pass | pass |
| `surface-diff --base auto` | pass (minor bump + migration note) | not separately re-run |

## NOT RUN

- npm publish / git tag of contracts 0.2.0 (owner gate).
- Remote CI on GitHub (token/setup elsewhere).

## Open questions / owner actions

- Publish `@stallforge/contracts@0.2.0` when ready (trusted publishing).
- None blocking the next plan.
