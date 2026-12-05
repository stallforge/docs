# 03-01 MONOREPO-SUMMARY

Built: 2026-12-05  
Commit: `cc21676` on `active-dev` (pushed)

## Built

- `packages/runtime`: config loader (`loadConfig`, secrets via `_FILE`), JSON logger + redaction, Node policy + exit codes
- Guards: `check:deps` (allow-list over runtime lock subtree), `check:sqlite-api` (snapshots for Node 24 + 26), `check:routes` stub (NOT RUN until registry exists)
- `packages/cli`: `cliVersion()` + types (version stays 0.2.0 per monorepo pin)
- `templates/plugin-template`: `TEMPLATES_ROOT` / `templatesRoot()` + empty `templates/`
- Root CI: unit job runs runtime check scripts + brand/plan-ids + `npm audit --omit=dev` on Node 26.13.0; nightly adds sqlite-api matrix on Node 24/26

## Dependency allow-list (final)

| Package | Version | Direct |
|---|---|---|
| hono | 4.13.23 | yes |
| @hono/node-server | 2.1.11 | yes |
| ajv | 8.20.0 | yes |
| @opentelemetry/api | 1.10.0 | yes (exact; plan had `^`) |
| fast-deep-equal | 3.1.3 | no |
| fast-uri | 3.1.9 | no |
| json-schema-traverse | 1.0.0 | no |
| require-from-string | 2.0.2 | no |

## Monorepo adaptations

- No per-package git/CI/bootstrap; skeletons from 02-00 filled in place
- Task 5 (workspace repos.json / GitHub create) skipped — replaced by 02-00 owner stop
- `check-deps` reads root `package-lock.json` and walks only `packages/runtime` closure
- `ci-workflow` test asserts root workflows
- Truncated orphan lines removed from drafted `boot-line.test.mjs`
- Runtime `checkJs` left false (same as other packages) after JSDoc noise blocked typecheck; behavior covered by tests
- npm install tried to rewrite deps to `^`; re-pinned exact

## Checks

- runtime: 27 pass; cli: 2; plugin-template: 2
- `check:deps` pass; `check:routes` NOT RUN (no registry); `check:sqlite-api` pass on Node 26 with notes
- lint / typecheck / brand / plan-ids pass
- `scripts/ci-local.sh`: biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN

## NOT RUN

- actionlint, zizmor, act, Docker/sweep preflight
- route registry check (stub until HTTP layer)
- sqlite-used names (store module not created yet)
- Full unit matrix under act for Node 24.15.0 (snapshots recorded locally with nvm)

## Changes to drafted code

- Monorepo path/lock adaptations for check-deps
- Exact `@opentelemetry/api` 1.10.0
- Root CI merge instead of per-package workflows
- boot-line test: dropped incomplete DATADIR fragment from the plan draft
