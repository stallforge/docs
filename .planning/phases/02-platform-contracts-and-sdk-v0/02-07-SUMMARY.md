# Plan 02-07 summary

**Status:** complete  
**Date:** 2026-12-02

## What was built

- New private GitHub repository `stallforge/workspace` on `active-dev`
- `repos.json`, sync, test-all, gen-workspace (regenerates parent `polyrepo.code-workspace`)
- Lockstep release script (dry-run default; prepare/tag never push or publish) and `templates/publish.yml` (trusted publishing, npm@12.2.3, pinned action SHAs)
- Rename-brand script (brand module + scope only; leftovers listed)
- Cross-repo workflow in workspace (source) with byte-identical copy in contracts; publish workflow copies in contracts and plugin-sdk

## Verification

- workspace: **49 tests pass**; lint, plan-ids, brand check pass
- contracts: **244 tests pass** (with new workflows)
- plugin-sdk: **135 tests pass** (with publish workflow)
- `ssh-keygen` present; prepare/tag tests **ran** (not skipped)
- Node 24.15: **not run**

## Real-tree dry runs (recorded)

### sync `--dry-run` (after commits)

```
skipped       planning  (no remote is configured for this folder)
current       contracts
current       plugin-sdk
current       workspace
```

### release `--version 0.2.0` (after commits)

Expected freeze-gate blockers only:

- `FAIL not-private` contracts and plugin-sdk
- `FAIL changelog` contracts and plugin-sdk (no `0.2.0` / Migration notes section yet)
- all other checks ok, including publish-workflow and tests

## Pins

- Actions: `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (v7.0.1), `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (v7.2.0)
- npm in publish template: `12.2.3`
- workspace devDependencies: biome 2.6.9, commitlint 21.3.0, husky 9.1.7, typescript 7.0.2, @types/node 26.6.11

## Changes to drafted code

- YAML string quotes in publish/cross-repo matrices matched workflow tests (double quotes)
- `rename-brand.mjs`: renamed local `escape` helper to `escapeRegex` (Biome no-shadow of global `escape`)
- `release.mjs` `tagRepo`: write tag message to a temp file and use `git tag --cleanup=verbatim -F …` so markdown `### Migration notes` headings are kept (git’s default cleanup drops `#` lines)

## Commits

- workspace: `9437526`, `f9c9f23`, `a1c9ed2`, `6ba6efa`, `a389d87`
- contracts: `e81568a`
- plugin-sdk: `5fccf0a`

## Owner actions still open

1. Protect `main` on each repository
2. Set `REPOS_BASE_URL` / SSH for day-to-day sync (local remotes already point at GitHub)
3. Fine-grained read-only `CROSS_REPO_READ_TOKEN` Actions secret on private repos
4. Confirm signing key is registered on GitHub (local signing already works)
5. Register npm scope; configure trusted publishers for `publish.yml`
6. Clear `private` in package manifests at freeze/release time
7. Rename leftovers (package names / README name notes) when the brand is final — rename script does not rewrite those

GitHub repositories created and first push of contracts, plugin-sdk, and workspace on `active-dev` are done.
