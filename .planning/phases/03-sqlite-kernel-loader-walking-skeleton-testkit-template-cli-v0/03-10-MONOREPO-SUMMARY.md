# 03-10 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `51be469` (plugin-template), `0f3faa9` (cli commands), `f4ae660` (docs). Head after plan: `f4ae660`. Paths: `packages/cli`, `templates/plugin-template`. Git at monorepo root.

## Install (YOLO-approved)

| Package | Pin | Notes |
|---|---|---|
| `rolldown` | `1.3.4` | no install/preinstall/postinstall/prepare lifecycle |
| `@oxc-project/types` | `0.160.0` | dry-run/optional OK |
| `@rolldown/pluginutils` | `1.1.1` | dry-run/optional OK |
| `@rolldown/binding-linux-x64-gnu` | `1.3.4` | platform binding on this machine |
| `@stallforge/contracts` | `0.4.0` | workspace exact (not `file:`) |
| `@stallforge/plugin-sdk` | `0.4.0` | workspace exact |
| `@stallforge/plugin-template` | `0.1.0` | workspace exact |

Install used `--ignore-scripts`. Owner plan stop for install overridden by YOLO + verified `npm view`.

## Built

- `templates/plugin-template`: example + payment templates, `_common`, rendering API, `tools/sync-payment.mjs`, `templates:check` / `templates:write`
- `packages/cli`: create, validate, test, dev, publish, doctor; Rolldown build; bundle layout + verify; contributor loop + bad-plugin matrix
- CLI version left at `0.2.0` (Changesets / first monorepo version); `private: true` kept

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| `@stallforge/cli` tests | 51 pass | 51 pass |
| `@stallforge/plugin-template` tests | 13 pass | 13 pass |
| `templates:check` | pass | — |
| lint / typecheck / brand / plan-ids | pass | — |

## Monorepo deltas

- Paths → `packages/cli`, `templates/plugin-template`; git at monorepo root
- `file:` links → workspace exact versions
- No per-repo `.github/workflows` (root CI)
- `sync-payment` fixture path → `../../packages/plugin-sdk/fixtures/fake-payment`
- Exact-pin tests skip `file:` / workspace-linked specs
- Mid-stack command commits not split: `main.mjs` imports every command

## NOT RUN

- `scripts/ci-local.sh` actionlint / zizmor / act (tools missing or skipped per prior progress)
- npm publish

## Name gate / money spot-check

Record only: brand literals confined to brand module + allow-list; no money changes in this plan.
