# Plan 03-10 Summary

**Completed:** 2026-12-02
**Status:** done locally (committed on active-dev in `cli` and `plugin-template`; not pushed)

## Built

Filled the `plugin-template` and `cli` scaffolds: example and payment templates with shared rendering; create, validate, test, dev, publish and doctor; Rolldown 1.3.4 pinned in the CLI; contributor loop and bad-plugin matrix green on Node 26.13.0 and 24.15.0.

## Toolchain

- Rolldown version installed and pinned: `1.3.4`
- Resolved platform binding on this machine: `@rolldown/binding-linux-x64-gnu@1.3.4` (other platform bindings are listed as optional in the lockfile)

## Test counts

| Repository | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| `cli` | 50 pass | 50 pass |
| `plugin-template` | 14 pass | 14 pass |

`node ../cli/bin/cli.mjs doctor` from `cli`: 7 ok lines (node, type-stripping, bundler, sdk, templates, slots, plugin skipped).

## Assumptions checked

1. **Template bundler setting.** Confirmed: no template file names a bundler; the pin lives in the CLI and registry entry.
2. **`dev` command.** Built: testkit host, `--call`, reload on change, `--once`.
3. **Rolldown bare import.** Confirmed: an unresolved bare specifier remains visible to the scan (example message names `bare-specifier` and the package); validate rejects it. The test also accepts a build error that names the specifier.
4. **Capability scan on minified output.** Confirmed workable: unused-capability warning path passes; undeclared capability is an error. Scan unions bundle and source as drafted.
5. **Testkit loader on TypeScript source.** Confirmed for the single-file templates: `dev --once` and unit tests load `.ts` entry via type stripping.
6. **SDK / contracts surface.** Used exactly: `SDK_VERSION`, `scan`, `createTestkitAdapter`, `runSlotSuite`, `SLOTS`, `validateManifestText`, `sdkSatisfies`, `explainRange`, `getShape`, `exampleOf`, `brand`.
7. **`node --test` glob.** Confirmed: child `node --test 'test/**/*.test.*'` works for author unit tests inside `cli test`.
8. **Recursive `fs.watch`.** Confirmed: reload test passes within the 10s wait (observed ~200 ms).
9. **Linked `file:` dependencies.** Left as `file:../…` for the gate plan to replace at publish time.

## Changes to drafted code

- **Task 1 ordering:** payment folder deferred; `templates.test.mjs` expected `['example']` until Task 2, then `['example', 'payment']`.
- **CLI typecheck (TypeScript 7):** `baseUrl` removed (TS5102). Added `types/shims/*.d.ts` and `tsconfig` `paths` for `#sdk`, `#sdk/*`, `#contracts/*` so checkJs does not follow sibling sources. JSDoc on `create.mjs` slot variable, `check.mjs` `scanBundle`, `bundle.mjs` `sourceTag`, `dev.mjs` host/timer, error narrowing in `dev`/`test`/`publish`.
- **`test/main.test.mjs`:** call `box.clear()` after `scaffold` before asserting doctor prints 7 lines (create leaves two stdout lines; the draft omitted the clear). Intent of the test is the doctor line count only.
- **Stubs:** `test`/`dev`/`publish`/`doctor` started as `not available yet` until Tasks 2–3 replaced them.
- Biome format-only fixes on drafted files; `UNTESTED DRAFT` markers removed after green.

## Verification

| Check | `cli` | `plugin-template` |
|---|---|---|
| lint | pass (warnings on `any` in public `.d.ts` / shims) | pass |
| format check | pass | pass |
| typecheck | pass | pass |
| brand:check | pass | pass |
| plan-ids:check | pass | pass |
| templates:check | n/a | pass |
| npm test (26 + 24) | 50 / 50 | 14 / 14 |

## NOT RUN

- Remote CI (no push; `CROSS_REPO_READ_TOKEN` / sibling clone not exercised from GitHub Actions).
- npm publish and replacing `file:` dependency links with exact published versions (final gate plan).
- Creating GitHub repositories or first push (owner checkpoint).

## Open owner actions

- Push the `cli` and `plugin-template` commits on `active-dev` when ready.
- Ensure `CROSS_REPO_READ_TOKEN` (or equivalent) so CI can clone siblings; do not weaken the workflow around a missing token.
- Final gate: publish packages and replace `file:` links with exact versions; keep `private: true` until that gate.
- Optional: Biome migrate away from deprecated `linter.rules.recommended` (info only; shared scaffold).

## Commits (local, not pushed)

`plugin-template`: template rendering; payment template.
`cli`: create and validate; test and dev; publish/doctor; contributor loop test; CI and docs.
