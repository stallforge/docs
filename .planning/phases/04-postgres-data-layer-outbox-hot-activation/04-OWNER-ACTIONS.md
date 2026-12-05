# Owner actions after the PostgreSQL release close

Checklist. Progress as of 2026-12-03 (assistant acted with owner “do it on my behalf”; CI skipped by owner after local green).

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
10. [x] Rebuild plugin bundle; `print-hash` `021ed5b6308964730c4bfa0e50085433950f725b8b924172d816e1e92120143f`; runtime `image-plugins.json` written.
11. [x] Pin runtime; merge runtime PR; tag `v0.2.0` (CI skipped by owner after local proof).
   - PR: https://github.com/stallforge/runtime/pull/1 (merged merge-commit `f169438`).
   - Tag: `v0.2.0` (signed SSH) on `main`.
   - Pins: `@stallforge/contracts@0.3.0`, `@stallforge/plugin-sdk@0.3.0`; version `0.2.0`.
   - Local proof: `test:pg` 39/39; `test:pg:worker` 12/12 after teardown fix.

Workspace gates PR: https://github.com/stallforge/workspace/pull/4 (merged).

## Apply closing records

12. [x] Paste **Record 1** as **D-102** in `09-decision-log.md` (soak numbers updated after fix).
13. [x] D-97 tally note: seven repositories; seventh is `database-postgres` (in D-102 text).
14. [x] Apply **Record 2** statuses to `.planning/REQUIREMENTS.md` mapping table (32 rows).

## Gate keys

- `platform_0_3_0_published` — set
- `database_postgres_first_publish_done` — set

## Freeze-check notes (non-blocking for Phase 4 close)

- `owner-actions` warns on `second_vendor_waiver` / `rls_default_decided` because those keys are strings, not `true` (postgres-release check accepts the string forms).
- `plugin-pin` can false-fail: `print-hash` stdout ends with `bytes N`, and freeze-check takes the last token.
- `links-pinned` warn: `database-postgres` still has file: links in the local workspace checkout (expected until that package is consumed only from npm).
