# Plan 03-01 Summary

**Completed:** 2026-12-02
**Status:** done (local green; remotes created and first-pushed)

## Owner answers (quoted)

> "proceed no objection"

Interpreted as: create private GitHub repositories under `stallforge`, Cursor runs `gh`, first push of `active-dev` for each, then update workspace.

## What was created

| Repository | Local path | Remote | Commits on active-dev |
|---|---|---|---|
| runtime | `/home/mrjarvis698/runtime` | https://github.com/stallforge/runtime (private) | scaffold, node policy, ci guards |
| cli | `/home/mrjarvis698/cli` | https://github.com/stallforge/cli (private) | scaffold |
| plugin-template | `/home/mrjarvis698/plugin-template` | https://github.com/stallforge/plugin-template (private) | scaffold |

Workspace list now: planning, contracts, plugin-sdk, runtime, plugin-template, cli, workspace.

## Changes to drafted code

- Restored truncated third boot-line test for unknown prefixed variable (`DATADIR`).
- JSDoc / small type fixes in config and redact for TypeScript 7 `checkJs`.
- Optional chain in `check-deps` for Biome `useOptionalChain`.
- Kept planning `dir` as `stallforge` (live value) instead of drafted `commerce-os-project-docs`.

## Final dependency allow-list

Direct: `@hono/node-server` 2.1.11, `@opentelemetry/api` 1.10.0 (`^1.10.0`), `ajv` 8.20.0, `hono` 4.13.23.
Transitive (ajv only, four packages): `fast-deep-equal` 3.1.3, `fast-uri` 3.1.9, `json-schema-traverse` 1.0.0, `require-from-string` 2.0.2.
Internal: contracts, plugin-sdk. Install scripts: none.

## node:sqlite snapshots

| Node major | Version written | Result |
|---|---|---|
| 26 | 26.13.0 | written and checked locally |
| 24 | 24.15.0 | written and checked locally (suite + check:sqlite-api green) |

## npm audit

`npm audit --omit=dev` on runtime: **found 0 vulnerabilities**.

## Verification run

- runtime: lint, typecheck, brand:check, plan-ids:check, check:deps, check:routes (NOT RUN stub: no registry yet), check:sqlite-api, npm test — green on Node 26.13.0; npm test and check:sqlite-api also green on Node 24.15.0.
- cli and plugin-template: lint, typecheck, brand:check, plan-ids:check, npm test — green.
- workspace: npm test green; `gen-workspace.mjs --check` reports unchanged after regenerate.

## NOT RUN

- Remote CI results for the three new repositories (workflows will need the cross-repo read token).
- `check:routes` registry enforcement (`--require-registry`) — stub until the HTTP layer adds the registry.
- Used-names check in `check:sqlite-api` — `src/store/sqlite-used.mjs` does not exist yet.

## Open owner actions

1. Add repository secret `CROSS_REPO_READ_TOKEN` to `stallforge/runtime`, `stallforge/cli`, and `stallforge/plugin-template` (same value as on `contracts`), with read access to `contracts`, `plugin-sdk`, and `workspace`. Until then, new CI jobs that clone siblings may stay red for a non-code reason.
2. Optional later: create `main` and branch protection when promoting (current default branch is `active-dev`).
