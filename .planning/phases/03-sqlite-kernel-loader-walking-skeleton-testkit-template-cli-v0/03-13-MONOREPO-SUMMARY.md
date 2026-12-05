# 03-13 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `c9940ea` (data/host), `cfb40ff` (adapter/body modes), `72b75cc` (docs). Head after plan: `72b75cc`. Paths: `packages/runtime`. Git at monorepo root.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Loader already exposes `manifestOf` / `bundleOf`; loader routes already use `bodyMode: 'json'`; `check:routes` allowlists `src/loader/routes.mjs` | match (from earlier loader work) |
| `prepareCredential` module export; boot record `provider` / `generation` / `state` | match |
| `audit.list` array (tests also accept `{ entries }` via helper) | match |
| `createSettings({ audit, vault })`; `scopeKeyOf(null, null)` → `platform`; `install` returns `{ dir, sha }` | match |
| Package version | left at 0.1.0 (Changesets); changelog under Unreleased |
| No new npm packages | match (`ajv` already present) |

## Built

- `src/data/{backend,sqlite-backend}.mjs`
- `src/host/{errors,shape,areas,network,events,cron,jobs,webhooks,webhook.routes,index}.mjs`
- `src/kernel/{loader-adapter,image-dir}.mjs`; assemble default `createKernelLoader`; serve passes `defaultImageDir()`; `env` / `imageDir` on loader context
- Route `bodyMode` (`schema` / `json` / `raw`) and `ctx.rawBody` on the HTTP layer
- Tests: `test/data/{conformance,sqlite-backend,local-cases}`, `test/host/*`, `test/http/body-modes.test.mjs`
- `docs/host-areas.md`; configuration link; changelog Unreleased line
- `.gitignore`: `data/` → `/data/` so `src/data` and `test/data` are tracked
- Types: `types/{data-api-shim,sdk-shim}.d.ts` (no explicit `any`)

## Testing delta

- `createRun` on sqlite harness and `bootWorld` (temp dirs + kernel registered before create; cleanup in `t.after` even when boot fails)
- Audit-sink wait uses `run.wait(...)` (not a fixed poll loop)
- `scripts/test-sweep.sh preflight` before / `leak-check` after host suite: remaining 0
- Job file ~0.53s; `node:timers` native `setTimeout` unaffected by replacing `globalThis.setTimeout`

## Red then green

Adapted plan drafts into `packages/runtime` (evolved polyrepo host imported later `tenancy/scope` and `adjust` cases — not used). Working reference used only where APIs matched this stage.

## Mutations

Not re-run in monorepo (evidence from polyrepo `03-13-SUMMARY.md` retained as reference).

## Changes vs drafted / polyrepo reference

- Paths → `packages/runtime`; git at monorepo root
- Host/data taken from plan drafts (not post-cutover reference with outbox / tenancy / adjust)
- Conformance lives in `test/data/conformance.mjs` (seven operations); not the later contracts `adjust` suite
- `bootWorld` supplies `MASTER_KEY` when `plugins.json` pre-exists; registers cleanup before `boot`
- Loader-adapter is the plan four-method seam (no `extension.mjs` yet)

## Final exports (vs Interfaces provided)

Match Interfaces provided for data backend, host areas, cron/jobs/webhooks, `createHostAreas`, `createKernelLoader`, `defaultImageDir`. Adapter also exposes `core`, `host`, `backend`, `settings`, `reactivate`, `deactivate`.

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | — |
| check:deps / check:sqlite-api / check:routes / check:boundaries | pass (13 routes) | — |
| `npm test` / explicit find for Node 24 | 378 pass | 378 pass |

## ci-local.sh

| Step | Result |
|---|---|
| Full `scripts/ci-local.sh` / act jobs | NOT RUN this turn (known act runner issue from prior plans; local gates above ran). Unrelated dirty `ACT_PIN` edit in working tree left untouched. |

## NOT RUN

- Mutations (polyrepo evidence only)
- Full `scripts/ci-local.sh` / remote CI
- PostgreSQL backend / container suites (not in this plan)

## Unrelated dirty tree (left alone)

- `.github/workflows/ci.yml`
- `packages/contracts/test/repo-setup.test.mjs`
- `scripts/ci-local.sh` (ACT_PIN bump not from this plan)

## Name / money

Record only; no rename or money-shape change in this plan.
