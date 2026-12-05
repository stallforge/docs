# 03-12 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `68f1670` (setup), `9a5e9db` (logger/units), `0bc1450` (assemble), `0c4f4e3` (serve/signals), `961264b` (docs). Head after plan: `961264b`. Paths: `packages/runtime`. Git at monorepo root.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| `prepareCredential` module export from `src/auth/identities.mjs` | match |
| Boot record `provider` / `generation` / `state`; `flipBootRecord` / `readBootRecord` | match |
| `audit.list` array (tests also accept `{ entries }`) | match |
| `lifecycle.addShutdownHook(name, fn, { timeoutMs })`; `shutdown` → `{ ok }` | match |
| `resolveKeyring` awaited; key file `<key_id>:<base64>`; `isFirstInstall` | match |
| Layer `getStage` / `authorize` / `authenticate` / `onDenied` / `services`; `layer.routes()` | match |
| `createRbac` → `seedCore`, `policies.register`, `assertIdentityNotLastSuperuser`, `buffer.flush` | match |
| Package version | left at 0.1.0 (Changesets); changelog under Unreleased |
| No new npm packages | match |

## Built

- `migrations/core/0050_setup.sql`: `setup_token`, `instance_stage`
- `src/setup/{stage,token,setup,setup.routes}.mjs`
- `src/kernel/{errors,boot-checks,stage-routes,plugin-seam,signals,assemble}.mjs`
- `src/commands/{index,serve}.mjs`, `src/main.mjs`, `"start"` script
- `src/obs/log.mjs` shim over `src/log`; Bearer/Basic value redaction in `src/log/redact.mjs`
- Tests: `test/setup/setup.test.mjs`, `test/kernel/{helpers,units,assemble,signals,process}.test.mjs`
- `docs/first-run.md`; configuration link; changelog Unreleased + migration note
- `tools/check-routes.mjs` allowlists `src/kernel/stage-routes.mjs`

## Red then green (adapted from plan + working reference)

Adapted plan drafts and reference under `/home/mrjarvis698/runtime` (no history merge). Evolved reference pieces stripped for this stage:

- `assemble.mjs` / `serve.mjs` / `commands/index.mjs` / `stage-routes` / `boot-checks` / `stage.refresh` taken from plan drafts (not post-cutover reference)
- Assemble readiness assertion: no `write-gate` check yet
- Loader seam test uses `context.registerRoutes([probe])` (not later `appRoutes`)
- HTTP tests read `msg` instead of `event` after logger unification

## Mutations

Not re-run in monorepo (evidence from polyrepo `03-12-SUMMARY.md` retained as reference).

## Changes vs drafted / polyrepo reference

- Paths → `packages/runtime`; git at monorepo root
- JSDoc on `KernelError`, `bootExitCode`, `createFirstSuperuser`, signal `proc.on`/`off`, `serve`/`main` error narrowing, `silentLogger` noop
- Test helpers set `DRAIN_MS=1000` for faster shutdown in kernel boots
- Obs behavioral cases reduced to shim assertions; Bearer/Basic case added to `test/log.test.mjs`

## Final exports (vs Interfaces provided)

Match Interfaces provided. Notes:

- `serve({ env, stderr })` only (no unused `argv`/`stdout`)
- Default `createLoader` → `createNoLoader()`; host plan swaps the default

## Loader interface (as the kernel calls it)

`createLoader(context) -> { start({ stage }), stop(), states(), restartRecommended() }`

`context`: `{ config, logger, store, audit, rbac, vault, keyring, layer, registerRoutes, readiness, dormancy, clock, stage: { current } }`

## Wiring later plans must do

- Append database-plugin management paths to `SETUP_STAGE_PATHS`
- Add `doctor` / `migrate` / `plugin approve` lines in `src/commands/index.mjs`
- Swap `createLoader` default to the real loader
- Container entry: `node src/main.mjs serve` (`npm start`)

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | — |
| check:deps / check:sqlite-api / check:routes / check:boundaries | pass (12 routes) | sqlite-api pass via suite |
| `npm test` / explicit find for Node 24 | 296 pass | 296 pass |

## ci-local.sh

| Step | Result |
|---|---|
| Full `scripts/ci-local.sh` / act jobs | NOT RUN this turn (known act `node24` runner issue from prior plan; local gates above ran) |

## NOT RUN

- Mutations (polyrepo evidence only)
- Full `scripts/ci-local.sh` / remote CI
- Windows SIGTERM process test (skipped when `win32`; ran on Linux)
- File-mode owner-only assertion on Windows (N/A; Linux covered)

## Name / money

Record only; no rename or money-shape change in this plan.
