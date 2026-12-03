# Owner actions after the PostgreSQL release close

Checklist. Progress as of 2026-12-03 (assistant acted with owner “do it on my behalf”).

## Before any publish

1. [x] Confirm `database-postgres` GitHub remote and first push (`postgres_repository_pushed`).
2. [x] Approve `npm pack --dry-run` lists for `contracts`, `plugin-sdk`, `database-postgres` (`package_list_approved_postgres`).
   - Done: `.npmignore` + `files` on `database-postgres`; packs exclude `.cursor`/tests.
3. [x] Clear `"private": true` on `database-postgres`; `## 0.1.0` + Migration notes in CHANGELOG.
4. [x] Confirm contracts and plugin-sdk changelogs have `0.3.0` with Migration notes.

## Second vendor / RLS

5. [x] `second_vendor_waiver` set in `owner-gates.json` (≥40 chars; local compose only).
6. [x] RLS default **on** — `rls_default_decided: true`.

## Publish order (owner — needs npm login + merge)

7. [x] Merge contracts PR → `main` (merge commit), tag `v0.3.0`, publish `@stallforge/contracts@0.3.0`.
   - PR: https://github.com/stallforge/contracts/pull/6 (merged); tag `v0.3.0`; npm via trusted publisher.
8. [x] `pin-links` for plugin-sdk done and merged; tag `v0.3.0` pushed; `@stallforge/plugin-sdk@0.3.0` and `@stallforge/contracts@0.3.0` confirmed on npm.
   - PRs: https://github.com/stallforge/plugin-sdk/pull/7 and https://github.com/stallforge/plugin-sdk/pull/8 (merged).
9. [x] Publish `database-postgres@0.1.0` (manual 2FA). Tag `v0.1.0` on main. Set `database_postgres_first_publish_done`.
   - PR: https://github.com/stallforge/database-postgres/pull/1 (merged; publish workflow added).
   - Gate key still unset in `owner-gates.json` until the owner confirms (see Open gate keys).
10. [x] Rebuild plugin bundle; `print-hash` `021ed5b6308964730c4bfa0e50085433950f725b8b924172d816e1e92120143f`; runtime `image-plugins.json` written.
11. [ ] Pin runtime (done on active-dev); merge runtime PR; tag `v0.2.0` after CI green.
   - PR: https://github.com/stallforge/runtime/pull/1 (open; postgres matrix still red on the last pushed SHA).
   - Pins: `@stallforge/contracts@0.3.0`, `@stallforge/plugin-sdk@0.3.0`; version `0.2.0`.
   - Local re-proof 2026-12-03: `npm run test:pg:logged` → **39/39 files passed** in 29m25s (including `conformance-pg` 25m50s). Harness/CI redesign and cutover audit/teardown fixes are **uncommitted** on `active-dev`.
   - Also local: focused boot-postgres / cutover-kernel / doctor-postgres green; typecheck green. `test:pg:worker` not re-run in this pass.

Workspace gates PR: https://github.com/stallforge/workspace/pull/4 (merged).

**Remaining to close item 11:** commit and push the runtime CI/harness fixes (one push), wait for green checks (including new `postgres-worker` job), merge PR #1 with a merge commit, push signed tag `v0.2.0`, then set gate keys `platform_0_3_0_published` and `database_postgres_first_publish_done`.

## Apply closing records

12. [x] Paste **Record 1** as **D-102** in `09-decision-log.md` (soak numbers updated after fix).
13. [x] D-97 tally note: seven repositories; seventh is `database-postgres` (in D-102 text).
14. [x] Apply **Record 2** statuses to `.planning/REQUIREMENTS.md` mapping table (32 rows).

## Open gate keys (remaining)

- `platform_0_3_0_published`
- `database_postgres_first_publish_done`

## Local tooling added (not yet on remotes)

- Workspace: `npm run cleanup:test` (tmp / optional Postgres scratch / optional `pgtest-*` Docker); `test-all --cleanup`.
- Runtime: `test:pg` whitelist + `test:pg:worker` + `test:pg:logged`; docs in `runtime/docs/testing-postgres.md`.
- Sibling repos: thin `cleanup:test` forwarders (contracts, plugin-sdk, cli, plugin-template, database-postgres).
