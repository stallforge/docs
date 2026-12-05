# Plan 03-14 Summary

**Completed:** 2026-12-02
**Status:** done (committed and pushed on `active-dev` in `runtime`)

## Built

Kernel guard and containment in `runtime`: `src/guard/*`, default `createKernelExtension` on the loader adapter, plugin approval (`src/plugin-admin/*`, `src/commands/plugin.mjs`), feature registry (`src/features/index.mjs`, `GET /api/features`), trust check for database plugins in `src/loader/boot.mjs`, extended `tools/check-boundaries.mjs`, `docs/trust-and-containment.md`.

Commits on runtime `active-dev`: `7191798`, `57f953a`, `f68077e`, `1e3ed12`, plus Task 5 changelog/docs commit.

## Red then green

- Task 1: tracer test failed on missing guard modules; green after four guard modules, extension (containment only), adapter default extension. Full suite green with default extension on every kernel host test.
- Task 2: remaining guard-kernel + units may have been green on first run (modules from Task 1); mutations below. Kernel guard file ~2.2s (`duration_ms` 2213–2220).
- Task 3: approval/routes/command/features tests failed on missing modules (`checkCorePlugins`/`ApprovalError`/ENOENT style); green after plugin-admin, features, command, E2/E3/E6. Slot suite fixture present at sibling `plugin-sdk/fixtures/slots/cache/index.mjs` (suite test ran).
- Task 4: boundaries failed missing `checkCorePlugins` export; database trust and containment doc ENOENT; internals-scan test already green from existing scan. Green after E4/E5 and doc. Existing boot dormancy fixture updated so the database plugin uses trust `official`.

## Mutations

| Mutation | Result |
|---|---|
| Count a listed domain code as a failure | Domain test fails |
| Sampler blame with several candidates | Unattributed test fails |
| Skip `timers.runAs` in the guard | Leak test fails |
| Let `reset` leave the forced mark | Reactivation test fails |
| Skip capability comparison | Wrong-confirmation test fails |
| Skip suite run (always `{ ok: true }`) | Failing-bundle replacement test fails |
| Skip denied audit write | Wrong-confirmation test fails (denied-row assertion) |
| Write approval in the command before comparison | Mismatch exit-code test fails |
| Remove database trust line in `inspect` | Database-must-be-official test fails |
| Remove the production `plugins/`/`fixtures` RULE entry | Planted boundary test fails (missing `src/a.mjs`) |
| Accept any bare import in `checkCorePlugins` | Core-plugin import test fails |

## Changes to drafted code

- checkJs: JSDoc on `ApprovalError.details`, optional `requestId` on `approve`, `readPluginList` `imageDir?: string | null`, catch cast in `plugin.mjs`.
- `RULES` built as one array (same rules as draft `RULES.push`); `check:boundaries` and CI already present.
- Boot dormancy test: database plugin `entryOver: { trust: 'official' }` after the new trust rule.
- Extension Task 3: `store`/`stage` on `createKernelExtension`; routes/admin/features wired (E6).

## Assumptions (1–12)

1. Confirmed: reused loader/registry/SDK suite/stage helpers/adapter seams; no second copies.
2. Confirmed: SDK `createGuard` runs `fn` synchronously inside async `run`; reasons `throw`/`blocked`/`timeout`/`failure`; domain codes excluded; `onOpen` once; `reset` clears.
3. Confirmed: in-process block after end; loop sampler (25 ms, attribution rule as drafted); infinite sync loop is the honest limit (documented).
4. Confirmed: closed/open only; open → deactivate reason `breaker`; reset only via reactivate / new guard.
5. Confirmed: global timer wrappers + ALS; `node:timers` untouched; `take` reads and clears; promisified timers not tracked (documented).
6. Confirmed: set compare, `recordApproval`, denied audit, suite only for exclusive+required replacement, `restart_required: true`. `readManifest`/`readBundle`/`bundleOf`/`runSlotSuite`/`suite_passed` shapes match.
7. Confirmed: unreviewed already refused; database must be official before import; `allow_unreviewed_plugins` / doctor deferred.
8. Confirmed: setup paths include list/approval/approve; handlers refuse non-database before admin; practical 401 without credential.
9. Confirmed gap: endpoint built; no SDK features method (client work).
10. Confirmed: boundary RULES + core plugin folder check + name check; empty plugins folder passes.
11. Confirmed: `conformanceAuditView` maps as drafted (used by tracer).
12. Confirmed deferred: enable/disable routes, half-open, upload, signatures, child-process, `allow_unreviewed_plugins`, doctor, SDK features, hot activation.

## Node confirmations

- Replacing `globalThis.setTimeout` leaves `node:timers.setTimeout` as the native function.
- AsyncLocalStorage store survives `await` / `setImmediate` (and end-to-end in the leak test).
- Kernel guard tests: ~2.2s wall (`duration_ms` ≈ 2220).

## Edits to earlier files

- `src/kernel/loader-adapter.mjs`: default `extension = createKernelExtension`.
- `src/commands/index.mjs`: `{ serve, plugin }`.
- `src/kernel/stage-routes.mjs`: three plugin admin paths on `SETUP_STAGE_PATHS`.
- `src/loader/boot.mjs`: database trust official check after `readManifest`.
- `tools/check-boundaries.mjs`: two RULES, `checkCorePlugins`, `checkNoPluginNames`, folded into `checkBoundaries`.
- `src/kernel/extension.mjs`: guard + admin/features routes (Tasks 1 and 3).
- `test/loader/boot.test.mjs`: official trust for database dormancy fixture.
- `docs/host-areas.md`: biome table alignment (format).

## Final exports

Match the interfaces table for guard, loop-watch, timer-watch, audit-view, extension (plus `routes` returning plugin admin + features after Task 3), approval service, plugin admin, plugin routes, feature registry, plugin command, boundary tool. `ApprovalError.details` typed for failures; `approve.requestId` optional.

## Scan refusals (containment Test 3)

| Plugin | Scan |
|---|---|
| `uses-fs` | `forbidden-import` `node:fs` |
| `uses-core` | `relative-import` to runtime internals |
| `uses-bare` | `bare-specifier` `lodash` |
| `clean` | active; only probe that ran |

## Gaps for the operations plan

- SDK features method / generated client
- Enable and disable routes (loader ops exist; no screen)
- `allow_unreviewed_plugins` and child-process path
- Doctor lines for unavailable child-process path
- Health-check wiring for the infinite synchronous loop case

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | — |
| check:deps / sqlite-api / routes / boundaries | pass | sqlite-api pass |
| `npm test` | 407 pass | 407 pass |
| `npm audit --omit=dev` | 0 vulnerabilities | — |

## NOT RUN

- Remote CI (local gate only).
- npm publish (owner must ask).
- Windows-only paths (not applicable on Linux).
