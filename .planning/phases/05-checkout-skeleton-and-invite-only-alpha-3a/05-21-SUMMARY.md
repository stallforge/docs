---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 21
subsystem: release-and-publishing
tags: [npm, oidc, trusted-publishing, actionlint, zizmor, release-workflow, docs]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: security policy, alpha guide, issue templates, and developer list check (05-20); VitePress docs site (05-04); testing guide (05-19)
provides:
  - scripts/check-publish.mjs and scripts/lib/publish-check.mjs (`npm run publish:check`) for offline tarball and publish metadata verification
  - .github/workflows/release.yml staged with dry-run, protected release environment, provenance switch, and tokenless OIDC
  - scripts/lint-workflows.mjs and scripts/lib/workflow-lint.mjs (`npm run workflows:lint`) wrapping actionlint and zizmor
  - docs/releasing.md with verified npm trusted publishing facts and owner hosted setup steps
affects: [phase gate (05-23), owner hosted npm and GitHub setup]

actuals:
  tasks: 3 of 4 complete (Task 4 is the blocking owner checkpoint, NOT RUN)
  commits: 4

plan_head_before: f30e62a
plan_head_after: dd513ef

tech-stack:
  added: []
  patterns:
    - "Offline tarball verification via npm pack --dry-run --json --ignore-scripts with stubbable packRunner for unit tests"
    - "Workflow linting wrapper returning 0 (clean), 1 (findings), or 2 (missing tool reported as NOT RUN)"

key-files:
  created:
    - scripts/check-publish.mjs
    - scripts/lib/publish-check.mjs
    - scripts/lib/publish-check.test.mjs
    - scripts/lint-workflows.mjs
    - scripts/lib/workflow-lint.mjs
    - scripts/lib/workflow-lint.test.mjs
    - docs/releasing.md
  modified:
    - package.json
    - .github/workflows/release.yml
    - docs/testing.md

key-decisions:
  - "All three non-private workspace packages (@stallforge/contracts, @stallforge/plugin-sdk, @stallforge/cli) passed offline tarball checks without editing any package's files field."
  - "NPM_CONFIG_PROVENANCE is set from vars.PUBLISH_PROVENANCE == 'true' in env so it defaults to false while the repository is private, with no expression inside run: blocks."
  - "Stopped at Task 4 (owner hosted setup and first release): NOT RUN by the agent."

requirements-completed: []

coverage:
  - id: D1
    description: Offline tarball and metadata checker verifies exports, bin, main, types, files, README/license, forbidden test/secret/oversize entries, exact deps, repository metadata, and provenance flag
    requirement: DX-07
    verification:
      - kind: unit
        ref: "node --test scripts/lib/publish-check.test.mjs (12/12 pass)"
        status: pass
      - kind: other
        ref: "npm run publish:check (exit 0 on 3 packages)"
        status: pass
    human_judgment: false
  - id: D2
    description: Release workflow adds dry-run job, gates publish on dry-run, vars.RELEASE_ENABLED, and protected environment release, uses OIDC id-token: write only on publish with no stored npm token, and defaults NPM_CONFIG_PROVENANCE to false
    requirement: DX-07
    verification:
      - kind: other
        ref: "npm run workflows:lint, actionlint, zizmor, and release.yml grep checks (all exit 0)"
        status: pass
    human_judgment: false
  - id: D3
    description: Releasing guide records four npm trusted publishing facts with source URLs and fetch date, workflow/tarball details, and owner hosted setup steps
    requirement: DX-07
    verification:
      - kind: other
        ref: "npm run docs:build, plan-ids:check, brand:check, Source:/section: greps (all exit 0)"
        status: pass
    human_judgment: false
  - id: D4
    description: Owner hosted setup (release environment, RELEASE_ENABLED, npm trusted publishers) and first workflow run on main
    requirement: DX-07
    verification: []
    human_judgment: true
    rationale: "Requires owner GitHub repository settings, npmjs.com 2FA/trusted publisher configuration, and manual environment approval; NOT RUN by the agent."

duration: ~15min
completed: 2026-12-06
status: checkpoint
---

# Phase 05 Plan 21: Release Workflow, Tarball Check, and Releasing Guide Summary (stopped at Task 4 checkpoint)

**Offline tarball checker (`publish:check`), staged and approval-gated OIDC release workflow, local workflow linter (`workflows:lint`), and verified releasing guide (`docs/releasing.md`); Task 4 (owner hosted setup and first release) is NOT RUN.**

## Accomplishments

- **Task 1 (`866896c`):** Implemented `scripts/lib/publish-check.mjs`, `scripts/check-publish.mjs`, `scripts/lib/publish-check.test.mjs` (12 unit tests using temp fixtures and stubbed `npm pack` JSON), and root script `publish:check`. Verified all three publishable packages (`@stallforge/contracts`, `@stallforge/plugin-sdk`, `@stallforge/cli`) pass offline without modifying their `package.json` `files` fields.
- **Task 2 (`09561a8`, `221a97c`):** Updated `.github/workflows/release.yml` (in its own commit) to add `dry-run` (`needs: verify`, `contents: read` only, `persist-credentials: false`, `npm ci --ignore-scripts`, `check-publish.mjs`, `changeset status`, and `npm publish --dry-run --ignore-scripts` per public package), wire `publish` (`needs: dry-run`, `environment: release`, `contents: read` + `id-token: write`, no npm tokens), and switch `NPM_CONFIG_PROVENANCE` from `vars.PUBLISH_PROVENANCE == 'true'`. Built `scripts/lib/workflow-lint.mjs`, `scripts/lint-workflows.mjs`, `scripts/lib/workflow-lint.test.mjs` (6 unit tests), and root script `workflows:lint` wrapping `actionlint` and `zizmor` with distinct exit codes `0` (clean), `1` (findings), and `2` (`NOT RUN` when missing). Both `release.yml` and `pages.yml` passed `actionlint` and `zizmor` with zero findings.
- **Task 3 (`dd513ef`):** Verified npm trusted publishing facts via WebFetch against npm docs (`docs.npmjs.com/trusted-publishers/`, `docs.npmjs.com/cli/v11/commands/npm-trust/`, `docs.npmjs.com/creating-and-publishing-scoped-public-packages`, `docs.npmjs.com/staged-publishing/`), wrote `docs/releasing.md` with `Source:` citations and fetch date `2026-12-06`, and linked it from `docs/testing.md`.

## Task Commits

All commits on `active-dev`, SSH-signed (`Good "git" signature`), DCO signed off (`git commit -s`), and pushed to `origin/active-dev` (`f30e62a..dd513ef`):

| Commit | Subject |
|---|---|
| `866896c` | `build: check every package tarball before publishing` |
| `09561a8` | `ci: stage the release workflow behind a dry run and an approval gate` |
| `221a97c` | `build: lint the release and docs workflows locally` |
| `dd513ef` | `docs: add the releasing guide` |

## Verification (exit codes on `dd513ef`)

| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | 1095 files clean (`check-pins.mjs` + Biome) |
| `npm run typecheck` | 0 | All workspaces typechecked cleanly |
| `npm run plan-ids:check` | 0 | Clean |
| `npm run brand:check` | 0 | Clean |
| `npm run test:route-policy` | 0 | 125 routes checked; 12/12 tests pass |
| `npm run docs:build` | 0 | VitePress build complete with zero SSR errors |
| `node --test scripts/lib/publish-check.test.mjs` | 0 | 12/12 pass |
| `node --test scripts/lib/workflow-lint.test.mjs` | 0 | 6/6 pass |
| `node --test "scripts/lib/*.test.mjs"` | 0 | 67/67 pass |
| `npm run publish:check` | 0 | 3 packages (`@stallforge/contracts`, `@stallforge/plugin-sdk`, `@stallforge/cli`) pass |
| `npm run workflows:lint` | 0 | `actionlint` 1.7.7 + `zizmor` 1.5.2 clean on `release.yml` and `pages.yml` |
| `actionlint .github/workflows/release.yml` | 0 | Clean |
| `zizmor .github/workflows/release.yml` | 0 | No findings (`impostor-commit`, `ref-confusion`, `known-vulnerable-actions` skipped by zizmor without a GitHub token) |
| `grep -v '^ *#' .github/workflows/release.yml \| grep -q "environment: release"` | 0 | Present |
| `! (grep -v '^ *#' .github/workflows/release.yml \| grep -q -i "NODE_AUTH_TOKEN\|secrets\.NPM")` | 0 | Absent |
| `grep -c "Source:" docs/releasing.md` | 0 | Count: 4 |
| `head -6 docs/releasing.md \| grep -c "^section:"` | 0 | Count: 1 |

Also inspected (not modified):
- `actionlint` (all workflows) and `zizmor .github/workflows` (`ci.yml`, `nightly.yml`, `pages.yml`, `release.yml`): exit 0, no findings in untouched workflows.
- `npm run docs:report`: exit 0 in report mode (7 pre-existing failures outside this plan: 6 links leaving `docs/`, `media.md` orphan; `docs/releasing.md` adds 0 findings).

## Deviations from Plan

1. **[Rule 3 - Blocking] Link from `docs/testing.md` to avoid docs orphan.** `docs-check.mjs` flags any unlinked page in `docs/` as an orphan, so added a cross-link to `releasing.md` in `docs/testing.md` (not listed in `files_modified`).
2. **Helper + test split for `lint-workflows.mjs`.** Added `scripts/lib/workflow-lint.mjs` and `scripts/lib/workflow-lint.test.mjs` so the workflow lint logic is unit-tested under `node --test` without needing to uninstall binaries.
3. **VitePress `<span v-pre>` wrapper in `docs/releasing.md`.** Wrapped `${{ vars.PUBLISH_PROVENANCE == 'true' }}` in `<span v-pre>` so VitePress does not evaluate `{{ ... }}` during SSR rendering.
4. **No `package.json` `files` edit needed.** All declared exports, `bin`, `main`, `types`, and `files` in `@stallforge/contracts`, `@stallforge/plugin-sdk`, and `@stallforge/cli` already appear in their tarballs, so none of the three package manifests were modified.

**Total deviations:** 4 (1 Rule 3, 3 minor). **Impact:** none on scope.

## Issues Observed (Pre-existing, Not Modified)

- **Broken frontmatter in two older changeset files:** `npx --no-install changeset status` currently exits `1` (`Could not parse changeset: missing or invalid frontmatter`) because `.changeset/route-response-cache.md` and `.changeset/storage-scan-profile.md` contain `## '@stallforge/...': minor` without a closing `---`. The `dry-run` job in `release.yml` runs `npx --no-install changeset status`, so those two pre-existing files must be fixed before running a release.
- **`packages/cli` `bin` normalization warning:** `npm publish --dry-run --ignore-scripts` in `packages/cli` succeeds (exit 0) but warns `"bin[stallforge]" script name bin/cli.mjs was invalid and removed` due to the leading `./` in `"./bin/cli.mjs"`. Left untouched per Task 1 scope rules.

## Not Run

- **Task 4 (Owner hosted setup and first release):** NOT RUN by the agent. Requires owner credentials, GitHub repository settings, npmjs.com 2FA, and `active-dev` promotion to `main`.
- **Hosted CI / GitHub Actions workflow execution:** NOT RUN (no packages published, no tags created, no release workflow triggered).
- **Full `npm test` / PostgreSQL suites / `npm run ci:local`:** Not run (no runtime, database, or plugin source code was changed).

## CHECKPOINT: Task 4 — Owner configures npm and GitHub, then runs the first release

**Status:** Blocked at human-action checkpoint (NOT RUN).

**What the owner must provide / perform (see `docs/releasing.md`):**
1. Fix the pre-existing frontmatter in `.changeset/route-response-cache.md` and `.changeset/storage-scan-profile.md` (if releasing with pending changesets) and promote `active-dev` to `main` via signed PR so the updated `.github/workflows/release.yml` is on `main`.
2. In GitHub repository settings -> **Environments**, create environment `release` and add yourself as required reviewer.
3. In GitHub repository **Variables**, set `RELEASE_ENABLED` to `true` when ready, and keep `PUBLISH_PROVENANCE` unset while the repository is private.
4. Check `npm view @stallforge/contracts`, `npm view @stallforge/plugin-sdk`, and `npm view @stallforge/cli`. For any package that does not yet exist on npm, perform a one-time manual `npm publish --access public` with 2FA.
5. On npmjs.com for `@stallforge/contracts`, `@stallforge/plugin-sdk`, and `@stallforge/cli`, add a **Trusted Publisher (GitHub Actions)** matching org `stallforge`, repo `stallforge-monorepo`, workflow `release.yml`, and environment `release`, and disallow token publishing.
6. Within 2 days, dispatch `release` on `main`, approve the `release` environment prompt after `guard`, `verify`, and `dry-run` pass, and confirm versions with `npm view`.

**Resume signal:** Reply `"release done"` with published versions, `"release failed"` with failing job and error text (no secrets), or `"skip release"` to keep reported as NOT RUN.

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Stopped: 2026-12-06 (at Task 4 checkpoint)*
