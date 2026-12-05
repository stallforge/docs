# 03-15 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `d91df11`, `7c0c4d2`, `44ed23d`, `d4fc5ec`. Head: `d4fc5ec`. Paths: `packages/runtime`, `packages/plugin-sdk` (call-shape case), root CI / `.gitignore`. Git at monorepo root.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| Interfaces from earlier plans (`main`, COMMANDS, store, loader, assessNode, conformanceAuditView, …) | match; reused, no second copies |
| Package versions | left at runtime 0.1.0 / sdk 0.4.0 (Changesets) |
| No new npm packages | match |
| Image context | monorepo mode copies root lock + workspaces (not polyrepo `file:` siblings) |
| Trust doc health-check wording | already corrected in 03-14; unchanged |

## Built

- `src/container.mjs`, `src/ops/{container-env,healthcheck,doctor}.mjs`
- Commands: `doctor`, `migrate`, `worker` (reserved refuse), `env-example`; registered in `commands/index.mjs`
- Setting `ALLOW_UNREVIEWED_PLUGINS` (bool, default false); doctor fails when true; loader still refuses unreviewed
- Host conformance: `test/conformance/kernel-adapter.mjs`, `test/conformance.test.mjs` — both hosts, `SKIPS` empty
- Image: `Dockerfile` (Node `26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072`), `compose.yaml`, `tools/image-context.mjs`, `tools/container-smoke.mjs` (test-resources label/cleanup), `docs/container.md`
- Scripts: `check:all`, `image:build`, `smoke:container`, `test:conformance-sqlite`
- CI: Node version assert on unit + image jobs; `image` job runs smoke; gate needs image
- SDK: call-shape case uses POST with body + GET without (real HTTP)

## Testing delta

- Smoke uses `scripts/lib/test-resources.mjs`: `createRun`, register before create, compose project `sft-<run-id>`, label override file, `cleanupAll` / `summary` / `leakCheck`, exit 2 NOT RUN without Docker
- Image context out folder at monorepo `.image-context/` (refuses nesting under a workspace package)
- Preflight / leak-check via `scripts/test-sweep.sh`

## Red then green

Adapted polyrepo `f2c964b`-era modules. Smoke first failed copying into nested `.image-context` under runtime; green after root out path + nest refuse. Brand check failed on `@stallforge/` string in image-context; green after deriving scope from package name. Unused `os` import in doctor test removed for biome.

## Mutations

Not re-run as separate commits; behaviour matches polyrepo summary (defaults overwrite, doctor finish, adapter hide audit, smoke assertions).

## Changes vs plan drafts

- Image context: monorepo lockfile + workspace copy (override path rules); sibling `file:` mode kept for unit test
- Dockerfile `WORKDIR /srv/packages/runtime`; single root `npm ci`
- Smoke: test-resources + compose label override; tagged `sft-<run-id>-image:smoke`
- CI at monorepo root (no sibling clone); image needs unit only
- Worker remains reserved refuse (not later postgres worker)

## Assumptions (1–15)

1–4, 7–14 confirmed as in polyrepo summary. 5–6 and 15 deferred/not built as decided. 8 adapted: monorepo lock instead of sibling `file:` locks. 11 already true from 03-14 trust doc.

## Adapter mappings (Task 3)

Restart-on-load; `readManifest` refusal; adapter `conflict`; headless admin + bearer; real `node:http`; strip platform headers including `api-version`; error envelope cut; strip `plugin <name>: ` prefix; `unknown_plugin` locally; `conformanceAuditView`. Kernel suite ~7.3s. `SKIPS`: empty both hosts.

## Container smoke

`npm run smoke:container -w @stallforge/runtime` → `smoke passed`, exit 0. All listed checks ok (token once, non-root, read-only, 127.0.0.1, healthy, doctor 0, SIGTERM, restart). Leak check passed.

## Failing-input proofs (four guards)

| Guard | Failing-input test name |
|---|---|
| deps | `a tree that matches passes; an extra transitive package fails with its name and path; dev packages are ignored` |
| routes | `route check: the real tree passes; a missing policy, hidden declaration, bad export, duplicate and empty tree fail` |
| sqlite-api | `diffs name added and removed members; a missing major, a changed surface and a missing used name fail` |
| boundaries | `core code that imports the test host, a plugin package, fixtures or a plugins folder, or names a plugin, is reported` |

`check:deps` → `dependency check passed: 8 recorded packages`.  
`npm audit --omit=dev` → `found 0 vulnerabilities`.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| runtime `check:all` | 430 pass | 430 pass |
| contracts `npm test` | — | 250 pass |
| plugin-sdk `npm test` | — | 166 pass |
| cli `npm test` | — | 51 pass |
| plugin-template `npm test` | — | 13 pass |
| container smoke | smoke passed | — |

## Final exports

`CONTAINER_DEFAULTS`, `applyContainerDefaults`, container entry, `liveness`, `runDoctor` / `formatReport` / `checkClock`, commands `doctor` / `migrate` / `worker` / `env-example`, `linkedSiblings` / `buildContext`, smoke script, `createKernelAdapter`, scripts `check:all` / `image:build` / `smoke:container`.

## Not built, by decision

- SDK `features` method (endpoint only)
- Translation file loading
- Worker role implementation (reserved refuse)
- Registry-published image
- Health-check auto-restart (unhealthy + operator/platform)

## NOT RUN

- npm publish (owner must ask)
- Registry image push / multi-arch / SBOM / hardened images
- `scripts/ci-local.sh` / `act` (dirty local edits on `ci-local.sh` / related files left unstaged; full act gate not claimed)
- Remote CI evidence for this head (recorded after push if workflows run)
- PostgreSQL 18 conformance (out of scope for this plan; merge-gate job remains for later)

## Gaps for the next plan (03-16)

- Exact commands: `npm run check:all -w @stallforge/runtime`, `node --test packages/runtime/test/conformance.test.mjs`, `npm run smoke:container -w @stallforge/runtime`, `npm run check:deps -w @stallforge/runtime`, Node floor via nvm 24.15.0
- Image digest pinned as above; smoke green; guards + 8 packages; audit 0
- Final gate / release / owner checklist
