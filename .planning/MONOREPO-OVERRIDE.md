# Stallforge monorepo override (binding)

## 1. Status and precedence

- Read this file first. It overrides repository, path, publishing and testing mechanics in the plans of Phases 2, 3, 4 and 4.1 (D-104, D-105, D-106).
- Where a plan task conflicts with this file, this file wins. Everything else in a plan (behavior, contracts, tests, drafted code) stays as written.
- Plan, phase, requirement and decision numbers are fine in this file and in the plans. The monorepo itself contains none (no code, comment, commit, branch name or file name).
- Text written for the monorepo says "Stallforge". Plan files keep some old wording ("Stallforge", "repository", "sibling") as history; read it through the rules below.

## 2. Decided facts (owner, 2026-12-05)

- ONE git monorepo `stallforge/stallforge-monorepo` (GitHub organization `stallforge`, private first). npm scope `@stallforge` is kept. There is no domain.
- The plugin registry (the signed directory, which holds signing keys) gets its OWN separate repository. Community plugins also live in their own repositories, created from the template.
- The seven built repositories (runtime, plugin-sdk, contracts, cli, database-postgres, plugin-template, workspace) are reference only: no merge, no history carried.
- Planning documents and rule sources live in a separate private docs repository. Assumed to sit next to the monorepo folder; the owner confirms the folder location.
- Branches: the two-branch model stays: `main` (protected, the owner merges by pull request) and `active-dev` (small signed commits).
- Phase 1 (spike lab) is not rebuilt or re-run (section 8).
- The test kit stays in plugin-sdk as the subpath export `@stallforge/plugin-sdk/testkit` (section 9, decided).

## 3. Mapping table (old name to monorepo path)

| Old name in a plan | Monorepo path |
|---|---|
| contracts | `packages/contracts` (`@stallforge/contracts`) |
| plugin-sdk | `packages/plugin-sdk` (`@stallforge/plugin-sdk`, with `./testkit`) |
| runtime | `packages/runtime` (private, ships as a container image on GHCR) |
| cli | `packages/cli` (`@stallforge/cli`) |
| database-postgres | `plugins/database-postgres` (private, bundled in the runtime image, not on npm) |
| plugin-template | `templates/plugin-template` (private folder the CLI copies out, not published) |
| workspace | dropped; the monorepo root holds its job |
| `$REPOS`, `../<name>` | the monorepo root and the mapped folder above |
| apps/admin | later (admin phase) |
| templates/storefront-starter | later |
| docs, infra | `docs/`, `infra/` in the monorepo (folder README only at first) |
| registry | its own separate repository (name and creation: owner) |

## 4. Translation rules (apply to every plan)

- `../<name>` and `$REPOS/<name>` become the mapped folder at the monorepo root. Verify commands run from the monorepo root.
- `git -C ../<name> ...` becomes plain git at the root with the branch model kept. No per-folder git.
- `npm --prefix ../<name> run x` becomes `npm run x -w <package name>`.
- `file:../x` sibling links become workspace links by the exact version of the local package. One lockfile at the root.
- Package-version rule: a task that says bump or pin a package version is replaced by "leave the version, Changesets decides at release". Slot shape, manifest schema and host contract versions written inside documents (for example "SDK 0.2.0 host contract") are not package versions and stay exactly as the plans say.

## 5. Replaced mechanics

| Plan mechanic | Replaced by |
|---|---|
| per-repo `git init`, remotes, first-push approvals, branch protection steps | one repository created once (owner stop in 02-00, private first) |
| sibling checkouts and `../` paths | npm workspaces |
| `file:` links and pin-links tooling | workspace links |
| per-repo CI that checks out other repos (siblings composite action, `ci-sibling-shas.json`) | one root CI (`.github/workflows/ci.yml`) |
| per-repo `tools/bootstrap-repo.mjs` | the root files built by 02-00 |
| `LAYOUT.txt`, `polyrepo.code-workspace` | dropped; Cursor opens the monorepo folder (the docs repository as a second folder if wanted); no workspace file is committed |
| workspace repo (repos.json, sync, test-all, lockstep release script, rename script, cross-repo workflow) | root `npm test`, Changesets and the root CI |
| cross-repository change tally | not needed (one change set across packages) |
| plan-number and brand checks per repo | one root copy covering all tracked files, with an allow-list for the product name in package scopes, rule files and docs. Adapt the allow-list, never weaken the check |

Plans with Monorepo delta (binding) blocks, and with Testing delta (binding) blocks: see section 12.

## 6. Publishing rules

- Public npm packages: contracts, plugin-sdk, cli. First monorepo versions: contracts 0.4.0, plugin-sdk 0.4.0, cli 0.2.0. npm shows contracts 0.3.0, plugin-sdk 0.3.0, cli 0.1.0, plugin-template 0.1.0 on 2026-12-05; verify with `npm view` before the first publish [unverified]. A published version is never reused.
- database-postgres is NOT on npm for now (bundled in the runtime image only). The runtime ships as a container image on GHCR. plugin-template is not published.
- Changesets, independent versions. ONE publish job, the only job with `id-token: write`, after the full merge gate, on a GitHub-hosted runner, provenance on. No `NPM_TOKEN` or any long-lived token in any workflow.
- Staged publishing with human approval for plugin-sdk and contracts [unverified: exact npm steps].
- The publish job stays disabled (`vars.RELEASE_ENABLED`) until the owner re-points each package's trusted publisher to `stallforge/stallforge-monorepo` and the monorepo release workflow (interactive 2FA, owner action).
- First publish only after the first fully green merge gate and an `npm publish --dry-run` per package, in the order contracts, plugin-sdk, cli. No manual first publishes.
- Old repositories are archived, not deleted, after the first monorepo publish.

## 7. Testing rules (binding; D-105, TEST-03 to TEST-16, TEST-52, TEST-53, TEST-57 to TEST-60, CI-57)

- Test first for code with logic. External services use a recorded fake behind the plugin slot, checked by the same slot contract suite as the real plugin. A plan's own words "no mocks" stay valid. No coverage number.
- Every test streams live, unbuffered, timestamped detail to stdout and to `.test-logs/<run-id>/run.log` (git-ignored); the path is printed at the start and the end.
- Shared helper `scripts/lib/test-resources.mjs` (Node built-ins only, tested by `scripts/lib/test-resources.test.mjs`). Export `createRun({ name })` returning `{ runId, label, namePrefix, logDir, logFile, log(level, message, fields), register({ kind, id, name, cleanup }), unregister(id), wait(what, timeoutMs, fn), cleanupAll(), installSignalHandlers(), summary(), leakCheck() }`.
- Label `stallforge-test=<run-id>`. Names `sft-<run-id>-`. Database names `sft_<short-run-id>_<suite>`. Containers, volumes, networks (compose project name `sft-<run-id>`), temp directories and databases all carry label or prefix.
- Cleanup is registered at creation and runs in `finally`, on failure, on timeout and on SIGINT or SIGTERM. `cleanupAll` runs in reverse order and is idempotent.
- One PostgreSQL 18 server per run, one database or schema per test or suite, dropped afterwards. Caps: `STALLFORGE_TEST_MAX_CONTAINERS` (default 2), `STALLFORGE_TEST_MAX_SUITES` (default 4). Never a container per test.
- `summary()` prints created, removed, remaining; remaining must be 0. A leak fails the run. No new run starts after a failed leak check.
- Sweeper `scripts/test-sweep.sh` with modes `preflight`, `leak-check`, `sweep`; it acts only on the label or the `sft` prefix, never an unfiltered remove or prune. A category whose tool is missing reports NOT RUN.
- Long runs are split into stages or shards, each with its own live log, timeout, cleanup and leak check, one runnable at a time.
- Merge gate: lint, typecheck, unit, contract, route-policy, import-boundary, SQLite and PostgreSQL 18 conformance. Nightly: PostgreSQL 16 and 19, soak, load, browser end-to-end. This replaces plan text that runs PostgreSQL 16 on every change.
- Done gate: affected tests while iterating, then `scripts/ci-local.sh` (actionlint, zizmor, biome check, then `act` for the build and test jobs; the publish job is skipped). Exit codes: 0 passed, 1 failed, 2 something NOT RUN. A missing tool or Docker is NOT RUN, never passed.
- Published packages (the test kit inside plugin-sdk) NEVER import from `scripts/`. The test kit carries its own small implementation with the same names; a root test asserts the same exported names and label format.

## 8. Phase 1 skip

- Phase 1 is not rebuilt. `spike-lab/` and the verdict files are read-only reference.
- No plan imports spike-lab code (checked by search). 02-02 and 02-05 name spike-lab and lib-sdk files as "copy the idea, never import"; 04-02 says "port" the pooler detection and lock test from spike 16: write new code, never import.
- Cursor reads spike material from the docs repository path, never from inside the monorepo, and never copies it in as a folder. 11 plan files cite spike verdicts as evidence only (02-01 to 02-06, 03-05, 03-08, 03-10, 03-14, 04-02).

## 9. Decided: test kit placement

- DECIDED (owner, 2026-12-05): the test kit stays in plugin-sdk as the subpath export `@stallforge/plugin-sdk/testkit`, exactly as the Phase 3 plans have it. There is no `plugin-testkit` package and no `packages/testkit`.
- Reasons it stays: one version for SDK plus test kit; it is already built and used by the CLI dev and test commands, the template and the conformance suite; it has no dependency on the runtime.
- Split-out triggers: move it to `packages/testkit` only if it gains heavy dependencies that every plugin author would install with the SDK (for example a browser driver or container tooling), or if it needs a different release schedule from the SDK.
- The old reasons (repository count, the old D-97 trigger) no longer apply in a monorepo.

## 10. Open items for the owner

- Re-point each package's trusted publisher (2FA); set `RELEASE_ENABLED` afterwards.
- Deprecate (pointing to the CLI) or remove `plugin-template` on npm; deprecate or remove the other old npm packages.
- Placement of the generated SDK client (not placed yet).
- Docs repository folder location; registry repository name and creation.
- Archive the old repositories after the first monorepo publish.
- Verify the exact action SHAs, tool pins and Biome rule names (marked verify in 02-00).

## 11. How Cursor applies this

1. Read this file.
2. Build 02-00 first (monorepo root), then the plans in numeric order. Waves are not renumbered.
3. Read the plan task. Where it conflicts with this file, this file wins.
4. Apply the path rules (sections 3 and 4).
5. Read the plan's Monorepo delta or Testing delta block if it has one.
6. For tests use the helper and the sweeper (section 7).
7. Before saying done run `scripts/ci-local.sh` and report NOT RUN honestly.
8. Never publish, push or create the GitHub repository without the owner.

## 12. Plans with delta blocks

- Monorepo delta (binding) blocks, right under the pointer line: 02-01, 02-05, 02-06, 02-07 (whole plan replaced), 02-08, 03-01, 03-02, 03-04, 03-16, 04-02, 04-12, 04.1-05.
- Testing delta (binding) blocks: 03-03, 03-13, 03-15, 03-16, 04-02, 04-11, 04.1-03, 04.1-04.
- 02-00 is the bootstrap plan itself (build it first). Every other plan carries the pointer line and, where it says "Repository for this plan", an added Monorepo sentence; the sibling-path "Notation" lines in the remaining plans are read through section 4.
- Where a plan says PostgreSQL 16 on every change, section 7 wins (merge gate PostgreSQL 18 only).
