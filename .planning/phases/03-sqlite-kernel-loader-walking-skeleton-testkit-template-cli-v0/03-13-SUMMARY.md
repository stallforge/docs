# Plan 03-13 Summary

**Completed:** 2026-12-02
**Status:** done locally (committed on active-dev in `runtime`; not pushed)

## Built

Host areas and SQLite data backend in `runtime`: `src/data/*`, `src/host/*`, `src/kernel/loader-adapter.mjs`, `src/kernel/image-dir.mjs`; loader `manifestOf` / `bundleOf`; route `bodyMode` (`schema` / `json` / `raw`); assembly default factory `createKernelLoader`; `docs/host-areas.md`.

## Red then green

- Task 1: accessors + sqlite-backend tests failed on missing modules / `manifestOf`; green after E1 and data backend (45 cases including reference harness).
- Task 2: areas/network tests failed on missing host modules; green (12).
- Task 3: events/jobs/webhooks tests failed on missing modules; green (12). Job file ~0.39s (no real waits). `node:timers` native `setTimeout` unaffected by replacing `globalThis.setTimeout`.
- Task 4: body-modes / kernel-host red; green after E2–E6, world master-key fix, webhook admin session (380 suite pass).

## Mutations

| Mutation | Result |
|---|---|
| Drop `scope_key` from `fetchRow` | Two-scopes case fails |
| Read wide numbers without `CAST(... AS TEXT)` | Digit round-trip case fails |
| Equality filter `IS ?` → `= ?` | Null-filter case fails |
| Skip null rule in asc cursor (`t.id > ?` only) | Still green (gap); null ordering covered by `orderSql` |
| Return secret from `settings.get` | Settings test fails |
| Skip network answer redaction | Secret-placeholder test fails |
| Drop private-address checks | Public-only network test fails |
| Audit action without `plugin.` prefix | Audit test fails |
| Skip catalog payload validation | Catalog schema test fails |
| Deliver event to claimant source | Own-emission test fails |
| Remove job `busy` check | Overlap test fails |
| Keep timers after `detach` | Detach/overlap test fails |
| Remove `env` from loader context | Hmac / env-secret tests fail |
| Remove capability recheck in `invoke` | Direct invoke assertion fails (added) |
| Webhook `bodyMode` not `raw` | Webhook raw-bytes test fails |
| Webhook stages include `setup` | Still green (`restrictToStages` strips it again; gap) |

## Changes to drafted code

- `.gitignore`: `data/` → `/data/` so `src/data` and `test/data` are tracked; `repo-setup` expects `/data/`.
- checkJs: `types/data-api-shim.d.ts`, `METHODS` on sdk shim; JSDoc on `bad`, `canonicalTime`, network/events/jobs/webhook errors, loader-adapter `core`/`api`.
- `test/host/world.mjs`: supplies `MASTER_KEY` because writing `plugins.json` before boot makes the data folder non-empty (no first-install key file).
- `test/host/kernel-host.test.mjs`: webhook case completes setup first (routes are system/commerce only); direct `host.invoke` capability assertion.
- `platform` scope helper accepts an unused plugin argument for checkJs.

## Assumptions (1–15)

1. Prior store/vault/settings/audit/loader names match; `scopeKeyOf(null,null)` → `platform`; `install` returns `{ dir, sha }`.
2. Loader needs `env` and `imageDir` in context (wired in assemble).
3. `manifestOf` / `bundleOf` added; `entry.dir` is the resolved folder.
4. `bodyMode` added; loader plugin routes use `json`; webhooks use `raw`.
5. `check:routes` already allowlisted `loader/routes.mjs`; webhook module exports `routes` with a real policy (13 routes).
6. No migration in 0060 range.
7–15. Platform scope, timestamp spelling, event/job/network/i18n rules, boot-time load, extension seam for guard: confirmed by green suite / docs.

## Reconciliation

- Loader interface: assembly default is `createKernelLoader`; seam still documents four methods; adapter also exposes `core`, `host`, `backend`, `settings`, lifecycle ops.
- Boot record: `provider` / `generation` / `state` unchanged.
- Audit list: tests accept array or `{ entries }` via `entries()` helper.
- `prepareCredential`: module export (unchanged from setup plan).

## Behavior vs SDK test host

Stricter here: `plugin.` audit action prefix; resolved private-address refusal; secret redaction of header values; host capability recheck with audit.

## Backend interpolation sites

Identifier checks on physical table / column names; parameterized values only; `CAST` for wide reads; null-safe `IS ?`; null-as-largest order and cursor predicates.

## Final exports

Match “Interfaces provided” for data backend, host areas, cron/jobs/webhooks, `createHostAreas`, `createKernelLoader`, `defaultImageDir`. Adapter return includes extra lifecycle members beyond the four-method seam.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | — |
| check:deps / sqlite-api / routes / boundaries | pass | sqlite-api pass |
| `npm test` | 380 pass | 380 pass |

## NOT RUN

- Push of runtime commits (plan: do not push unless owner approved).
- Remote CI.
- Windows-only skips (not applicable on Linux).

## Open owner actions

- Push runtime `active-dev` when ready.
- Optional: tighten cursor-null and webhook-setup-stage mutation coverage.
