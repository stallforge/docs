# Phase 3 owner actions

Checklist of steps only the owner can do. Gates in `owner-gates.json` were set on 2026-12-02 with the owner's permission.

## Keys in `workspace/freeze/owner-gates.json`

- [x] `runtime_cli_template_repositories_pushed`
- [x] `package_list_approved`
- [x] `cli_and_template_first_publish_done`
- [x] `platform_0_2_0_published`

## Merges done

- [x] contracts `active-dev` → `main` (PR #4)
- [x] plugin-sdk `active-dev` → `main` (PR #5)
- [x] workspace `active-dev` → `main` (PR #2)
- [x] runtime `main` created from `active-dev`

## Still open (npm UI / review)

- [ ] Configure trusted publishing on npm for `@stallforge/cli` and `@stallforge/plugin-template` (first versions were manual; later tags can use OIDC)
- [ ] Optional: confirm remote CI on both Node lines after the latest merges
- [ ] Optional: skim design choices in `03-16-SUMMARY.md`

## Closing records applied

1. [x] Record 1 pasted as D-100 in `09-decision-log.md`
2. [x] Record 2 statuses applied in `.planning/REQUIREMENTS.md` (65 Phase 3 ids)
3. [x] SYS-10 requirement text updated to Argon2id
