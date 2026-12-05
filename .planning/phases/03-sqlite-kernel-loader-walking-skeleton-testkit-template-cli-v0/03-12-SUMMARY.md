# Plan 03-12 Summary

**Completed:** 2026-12-02
**Status:** done locally (committed on active-dev in `runtime`; not pushed)

## Built

Setup mode and kernel assembly in `runtime`: migration `0050_setup.sql`; stage/token/first-superuser; setup routes; unified process logger (`src/obs/log.mjs` shim); kernel units (errors, boot checks, stage routes, plugin seam, signals); `createKernel` assembly; `serve` / `main` process entry with `npm start`; `docs/first-run.md` and changelog lines.

## Red then green

- Task 1: `test/setup/setup.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for `src/setup/setup.mjs`; green after migration `0050_setup.sql`, `errors`, `stage`, `token`, `setup`.
- Task 2: `test/kernel/units.test.mjs` red on missing kernel modules; green after shim + units; HTTP tests read `msg` instead of `event`.
- Task 3: assemble helpers/tests red on missing `assemble` / `setup.routes`; green (14 assemble cases).
- Task 4: signals/process tests red on missing entry modules; green after `signals`, `commands`, `main`, and `"start"` script.

## Mutations

| Mutation | Result |
|---|---|
| Remove `hasActiveSuperuser` check inside first-superuser tx | Parallel setup test fails |
| Remove `deleteSetupToken` | Tracer setup test fails |
| Set visible stage before commit in `moveTo` | Injected-failure test fails |
| Skip `isOpen` in `complete` | After-setup not_found test fails |
| `restrictToStages` returns route unchanged | Units stage-list test fails |
| `checkBootRecord` accepts `migrating` | Units boot-record test fails |
| Copy redaction pattern into obs shim | Shim-only units test fails |
| Setup routes stages `setup+system` and drop GET `isOpen` | Assemble tracer 404 assertions fail |
| Drop `restrictToStages` from `registerRoutes` | Assemble “only setup routes” test fails |
| Resolve keyring after `prepareSystemStore` | Master-key first-install test fails |
| Register store shutdown hook after final-flush | Shutdown and loader-factory tests still pass (gap: order not tightly asserted) |
| Second signal waits instead of exiting | Second-signal unit test fails |
| `process.exit(0)` without awaiting shutdown | Process SIGTERM test fails |
| Config/boot failure returns exit 0 | Invalid-setting process test fails (config path); bootExitCode-only change does not hit that test |

## Changes to drafted code

- TypeScript 7 checkJs: JSDoc on `createFirstSuperuser` input, `KernelError` exit codes, optional auth/RBAC/cache fields, `address` typing, silent-logger noop arity, error narrowing in `serve`/`main`, `any` casts for `proc.on`/`off` event names in `signals`.
- `stage.moveTo(tx, stage)` writes the row and defers the in-memory flip with `afterCommit` (draft had separate `writeStageRecord` + `afterCommit`).
- `serve({ env, stderr })` (draft listed unused `argv`/`stdout`).
- `tools/check-routes.mjs` allowlists `src/kernel/stage-routes.mjs` (dynamic `defineRoute` wrapper).
- Bearer/Basic credential-shaped values redacted in `src/log/redact.mjs` so moved obs cases pass on the one logger.
- `package.json` `"start": "node src/main.mjs serve"`; `repo-setup` script list did not require extending.

## Logger decision

- `src/obs/log.mjs` re-exports `createLogger`, `REDACTED`, `redact`, `reveal as revealed` from `src/log`, plus typed `silentLogger`.
- Behavioral cases live in `test/log.test.mjs` (including Bearer/Basic value redaction); `test/obs/log.test.mjs` only asserts the shim; HTTP tests assert `r.msg`.

## Assumptions

1. Prior exports used as-is; `prepareCredential` is a module export of `src/auth/identities.mjs`.
2. Boot record fields `provider` / `generation` / `state`; audit list accepted as array or `{ entries }`; `lifecycle.shutdown` returns `{ ok }`; keyring awaited.
3. One logger; obs is a shim (done).
4–10. Stage derivation, metrics token as value, shutdown hook registration order, denied-request audit limits, client address default, loader factory default no-op, deferred commands: confirmed by green suite / docs.

## Final exports

Match “Interfaces provided”, with these notes:

- `serve` takes `{ env, stderr }` only.
- `createSetup` / `createKernel` / stage / token / errors / seam / signals / `COMMANDS` / `main` / obs shim: as listed.

## Loader interface (as the kernel calls it)

`createLoader(context) -> { start({ stage }), stop(), states(), restartRecommended() }`

`context`: `{ config, logger, store, audit, rbac, vault, keyring, layer, registerRoutes, readiness, dormancy, clock, stage: { current } }`

Default factory: `() => createNoLoader()` from `src/kernel/plugin-seam.mjs`. Host plan changes that default by one import in `assemble.mjs`.

## Wiring later plans must do

- Append database-plugin management paths to `SETUP_STAGE_PATHS` in `src/kernel/stage-routes.mjs`.
- Add `doctor` / `migrate` / `plugin approve` as one line each in `src/commands/index.mjs`.
- Swap `createLoader` default to the real loader.
- Container plan runs `node src/main.mjs serve` (`npm start`).

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / format / typecheck / brand / plan-ids | pass | — |
| check:deps / sqlite-api / routes / boundaries | pass | sqlite-api pass |
| `npm test` | 297 pass | 297 pass |

## NOT RUN

- Push of runtime commits (plan: do not push unless owner approved for this repository).
- Remote CI.
- Windows SIGTERM process test (skipped when `process.platform === 'win32'`; ran on Linux).
- File-mode owner-only assertion on Windows (not applicable here; Linux suite covered it).

## Open owner actions

- Push runtime `active-dev` when ready.
- Optional: tighten a shutdown-order assertion (store-before-flush mutation still green).
