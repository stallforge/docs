# Plan 03-15 Summary

**Completed:** 2026-12-02
**Status:** done (committed and pushed on `active-dev` in `runtime`; workspace biome sync pushed)

## Built

Container ops in `runtime`:

- Entry and defaults: `src/container.mjs`, `src/ops/container-env.mjs`, `src/ops/healthcheck.mjs`; role commands `doctor`, `migrate`, `worker` (reserved refuse), `env-example`.
- Doctor: `src/ops/doctor.mjs` plus `src/commands/doctor.mjs` — offline checks for configuration, store, ledger, plugins, secrets, clock and data folder; Node version; child-process feature marked unavailable; fails when `<PREFIX>_ALLOW_UNREVIEWED_PLUGINS` is true.
- Host conformance: `test/conformance/kernel-adapter.mjs` and `test/conformance.test.mjs` — identical case ids on testkit and real kernel; `SKIPS` empty for both.
- Image and compose: `Dockerfile` (Node `26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072`), `compose.yaml`, `tools/image-context.mjs`, `tools/container-smoke.mjs`, image CI job, Node version assert step.
- Setting: `<PREFIX>_ALLOW_UNREVIEWED_PLUGINS` (boolean, default false). Loader still refuses trust `unreviewed`.
- Docs: `docs/container.md`; trust doc corrected so an infinite loop marks the container unhealthy (operator/platform restarts).

Related sibling fix: `plugin-sdk` `dd2509e` — conformance call-shape uses POST with body and GET without (real HTTP cannot carry a GET body).

Workspace: `4850006` syncs `biome.json` with the contracts copy (Node 24.15 suite was failing on drift).

Runtime commits on `active-dev` for this plan (among others): `6e26659`, `4cf2cea`, `b7c4bb0`, `0d1badc`, `7d77473`, `ca8af9c`, `d801b50`, `f2c964b`.

## Red then green

- Task 1: process/unit tests red on missing container modules; green after entry, defaults, healthcheck, role commands. Process SIGTERM test ran on Linux (not skipped).
- Task 2: doctor tests red on missing module; green after doctor checks and allow-unreviewed fail path. Permission test on non-root user green.
- Task 3: conformance red on missing adapter; green after kernel adapter. SDK call-shape case fixed (GET+body → POST+body + GET without). Plugin query schema needed `additionalProperties: { type: 'string' }` so Ajv accepts string query maps. Adapter settle waits for breaker/state.
- Task 4: image/compose tests red; green after Dockerfile (sibling `npm ci` for contracts + plugin-sdk + runtime), compose, image-context, smoke. Smoke printed `smoke passed` and exited 0. Brand check: `.image-context/` gitignored and removed from tree.
- Task 5: format failures blocked CI lint on the image/smoke files; biome `--write` then committed. Workspace Node 24 fail (`biome.json differs from contracts`) fixed by copying contracts `biome.json`.

## Mutations

| Mutation | Result |
|---|---|
| Hide a kernel conformance behavior in the adapter | Negative-control case fails |
| Skip allow-unreviewed doctor fail when setting true | Unreviewed-setting doctor test fails |
| Skip read-only / non-root assertions in smoke | Smoke checks fail (observed green path: all ok) |
| Drop sibling packages from image context | Image build cannot resolve `@stallforge/contracts` |

## Changes to drafted code

- checkJs: `/** @type {any} */(null)` for doctor store handle; healthcheck casts; smoke `freePort` / `AddressInfo` typing.
- Dockerfile: install contracts and plugin-sdk with `npm ci` in sibling folders before runtime (file: links in the lock tree).
- Kernel adapter: strip `api-version` with other platform headers; await breaker/state settle; conflict answered by adapter; remove `plugin <name>: ` error prefix for contract messages.
- Loader routes: plugin query object `additionalProperties: { type: 'string' }`.
- Image context copies only runtime items plus linked siblings; skips `.image-context`.
- Trust doc: unhealthy + operator/platform restart (not compose auto-restart).
- Biome format on smoke, image-context, and their tests.

## Assumptions (1–15)

1. Confirmed: reused interfaces from earlier plans; no second copies.
2. Confirmed: boot-time-only load via restart; mappings listed in adapter header (see below).
3. Confirmed: GET+body case fixed in plugin-sdk to POST+body + GET without; adapter never bypasses HTTP.
4. Confirmed: adapter strips `plugin <name>: ` from error messages; kernel keeps the prefix.
5. Confirmed not built: SDK `features` method (endpoint only).
6. Confirmed not built: translation files.
7. Confirmed: allow-unreviewed as config setting; loader refuses unreviewed; doctor fails when true.
8. Confirmed: image-context keeps sibling layout for `file:../` links.
9. Confirmed: brand rule — no product name in Dockerfile/compose; defaults via `envName`; env-example generated.
10. Confirmed: no registry image; quickstart is `image:build` then compose.
11. Confirmed: health check marks unhealthy; plain compose does not restart; doc corrected.
12. Confirmed: doctor offline (no migrate, no loader start); clock sample as drafted.
13. Confirmed: local Node 24.15.0 ran via nvm; CI assert step present; CI evidence recorded below.
14. Confirmed: roles `serve`, `doctor`, `migrate`, `plugin approve`, `env-example`, `worker` (reserved refuse).
15. Confirmed deferred: PostgreSQL, hot activation, outbox, registry/signatures, image publishing, multi-arch, SBOM, hardened images, maintenance mode, connection pooler.

## Adapter mappings and kernel fixes (Task 3)

Mappings (adapter header): restart-on-load; `readManifest` refusal for unusable name; adapter `conflict` on double load; headless admin + bearer sign-in; real `node:http` for routes; strip platform headers including `api-version`; cut error envelope to code/message/details; strip plugin error prefix; `unknown_plugin` locally; `conformanceAuditView` for audit; webhooks/jobs/events go to host areas.

Kernel / sibling fixes: plugin query schema; SDK call-shape case; smoke typing; doctor store typing.

`SKIPS`: `{ testkit: {}, kernel: {} }` — empty.

## Container smoke

`node tools/container-smoke.mjs` → `smoke passed`, exit 0. Checks included: image build, compose up, setup token once, non-root uid, read-only root, `127.0.0.1` port publish, health healthy, admin create, no password in logs, doctor exit 0, SIGTERM exit 0 within grace, restart keeps admin and no second token.

Base: `node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072`.

## Failing-input proofs (four guards)

Ran with `--test-reporter=spec` (and the routes case from `test/tools/check-tools.test.mjs`):

| Guard | Failing-input test name |
|---|---|
| deps | `a tree that matches passes; an extra transitive package fails with its name and path; dev packages are ignored` |
| routes | `route check: the real tree passes; a missing policy, hidden declaration, bad export, duplicate and empty tree fail` (in `test/tools/check-tools.test.mjs`; plan path `test/check-routes.test.mjs` does not exist) |
| sqlite-api | `diffs name added and removed members; a missing major, a changed surface and a missing used name fail` |
| boundaries | `core code that imports the test host, a plugin package, fixtures or a plugins folder, or names a plugin, is reported` |

`node tools/check-deps.mjs` → `dependency check passed: 8 recorded packages`.
`npm audit --omit=dev` → `found 0 vulnerabilities`.

## Node 24.15.0 and sibling suites

`nvm exec 24.15.0 node --version` → `v24.15.0`.
`nvm exec 26.13.0 node --version` → `v26.13.0`.

| Suite | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| runtime `npm run check:all` | 428 pass, 0 fail | 428 pass, 0 fail |
| contracts `npm test` | — | 259 pass |
| plugin-sdk `npm test` | — | 164 pass |
| cli `npm test` | — | 50 pass |
| plugin-template `npm test` | — | 14 pass |
| workspace `npm test` | — | 61 pass (after biome sync `4850006`; earlier 60 pass / 1 fail on biome drift) |

## CI evidence

Quoted from `gh run list` after pushes:

- runtime head `f2c964b` (`docs: record container doctor conformance and unreviewed setting`): `conclusion: success` for checks (26.13.0), checks (24.15.0), and image (run `46920566082`). Prior heads `ca8af9c` / `7d77473` failed lint on unformatted smoke/image-context; format fix is `d801b50`.
- Earlier runtime success: `0d1badc` conformance commit — `conclusion: success`.
- contracts: latest listed success on `471d91b`.
- plugin-sdk: latest `dd2509e` listed `failure` (sibling CI; local Node 24 suite green).
- cli / plugin-template: scaffold CI success.
- workspace: no workflow named `ci`.

## Exact commands for plan 03-16

- `npm --prefix ../runtime run check:all`
- `node --test ../runtime/test/conformance.test.mjs`
- `node ../runtime/tools/container-smoke.mjs` (or NOT RUN if no Docker)
- `node ../runtime/tools/check-deps.mjs` (expect 8 recorded packages)
- `npm --prefix ../runtime audit --omit=dev`
- Node floor: `nvm exec 24.15.0 npm --prefix ../runtime run check:all` and sibling `npm test` under the same nvm exec
- Dockerfile pins: Node `26.13.0-slim` digest `sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072`

Requirement-facing test files owned here: `test/ops/*`, `test/conformance.test.mjs`, `test/conformance/kernel-adapter.mjs`, `test/ops/image-files.test.mjs`, `test/tools/image-context.test.mjs`, `test/ci-workflow.test.mjs`, plus the four guard suites above.

## Final exports

Match the interfaces table: `CONTAINER_DEFAULTS`, `applyContainerDefaults`, container entry, `liveness`, `runDoctor` / `formatReport` / `checkClock`, commands `doctor` / `migrate` / `worker` / `env-example`, `linkedSiblings` / `buildContext`, smoke script, `createKernelAdapter`, scripts `check:all` / `image:build` / `smoke:container`.

## Not built, by decision

- SDK `features` method (endpoint only; client/schema work deferred)
- Translation file loading
- Worker role implementation (command reserved and refuses)
- Registry-published image
- Health-check auto-restart of an infinite loop (documented: unhealthy + operator/platform)

## NOT RUN

- npm publish (owner must ask)
- Registry image push
- Multi-arch / SBOM / hardened images
- workspace remote workflow named `ci` (none exists)
- plugin-sdk remote CI green on `dd2509e` (local green; remote still listed failure at SUMMARY time)

## Gaps / inputs for the final gate (03-16)

- Local Node 24.15 + `check:all` 428 green; smoke passed; deps 8 packages; audit 0.
- Conformance both hosts with empty SKIPS.
- Image digest and compose non-root/read-only/127.0.0.1 proven by smoke.
- Package publish and pin-links still owner-gated.
- Runtime CI on `f2c964b` green for both Node jobs and the image job.
