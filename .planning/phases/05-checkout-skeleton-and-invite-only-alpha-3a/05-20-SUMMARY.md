---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 20
subsystem: alpha-release
tags: [security-policy, alpha, issue-templates, alpha-check, docs]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: shipped docs pages, plugins and slot suites that ALPHA.md links to (05-19)
provides:
  - SECURITY.md with GitHub private vulnerability reporting and the 3 / 14 / 90 day timeline
  - ALPHA.md, an empty ALPHA-DEVELOPERS.md template and three issue forms with blank issues off
  - scripts/check-alpha.mjs and scripts/lib/alpha.mjs (`npm run alpha:check`, phase gate only)
  - docs/alpha.md
affects: [phase gate (05-23), release workflow (05-21)]

actuals:
  tasks: 3
  commits: 2

plan_head_before: abaf7d3
plan_head_after: f30e62a

key-files:
  created:
    - SECURITY.md
    - ALPHA.md
    - ALPHA-DEVELOPERS.md
    - .github/ISSUE_TEMPLATE/config.yml
    - .github/ISSUE_TEMPLATE/bug_report.yml
    - .github/ISSUE_TEMPLATE/plugin_feedback.yml
    - .github/ISSUE_TEMPLATE/docs_problem.yml
    - scripts/check-alpha.mjs
    - scripts/lib/alpha.mjs
    - scripts/lib/alpha.test.mjs
    - docs/alpha.md
  modified:
    - README.md
    - package.json
    - docs/start-here.md

key-decisions:
  - "Owner answered the first task with 'propose', so the plan's proposal applies exactly: GitHub private vulnerability reporting, 3 days to acknowledge, 14 days to a status update, 90 days to public disclosure."
  - "The alpha check is a root script only; a test pins that ci-local.sh, stage.mjs and every other package script never call it."

requirements-completed: [DX-05, DX-08]

coverage:
  - id: D1
    description: SECURITY.md names GitHub private vulnerability reporting and the 3, 14 and 90 day numbers next to acknowledge, update and disclosure
    requirement: DX-05
    verification:
      - kind: unit
        ref: "node --input-type=module checkAlpha on the repository: only failure is '0 of 5 to 10 developers'"
        status: pass
    human_judgment: true
    rationale: "GitHub private vulnerability reporting must be enabled by the owner in the repository Security settings before the policy is live; the agent cannot enable or confirm it."
  - id: D2
    description: Developer list check parses the table, validates handles, rejects emails and placeholder words, counts duplicates once, and fails outside 5 to 10
    requirement: DX-08
    verification:
      - kind: unit
        ref: scripts/lib/alpha.test.mjs (20 cases)
        status: pass
    human_judgment: false
  - id: D3
    description: Shipped developer list is an empty template, so the check exits 1 with '0 of 5 to 10 developers'; alpha:check is absent from ci-local.sh, stage.mjs and other scripts
    requirement: DX-08
    verification:
      - kind: unit
        ref: scripts/lib/alpha.test.mjs (template and gate-only cases)
        status: pass
      - kind: other
        ref: npm run alpha:check (exit 1, expected)
        status: pass
    human_judgment: false
  - id: D4
    description: ALPHA.md, three issue forms (name, body, secret warning, link to the security policy) and config.yml with blank issues off
    requirement: DX-08
    verification:
      - kind: unit
        ref: checkAlpha reports no file or template-key failure on the repository
        status: pass
    human_judgment: true
    rationale: "Whether the alpha guide reads well and lists the shipped and unshipped features truthfully needs a maintainer read."

duration: ~20min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 20: Alpha files and security policy Summary

**Security policy, alpha guide, issue forms and a phase-gate developer list check; the check fails by design until the owner names 5 to 10 developers.**

## Owner checkpoint (first task)

The first task was a blocking human-action checkpoint. The agent stopped and reported what it needed. The owner replied **"propose"**, and the **owner accepted the plan's proposal**: private channel is GitHub private vulnerability reporting, 3 days to acknowledge, 14 days to a status update, 90 days to public disclosure. `SECURITY.md` uses exactly those values and no other contact.

**Owner action still needed:** enable GitHub private vulnerability reporting in the repository's Security settings (Settings, Security, "Private vulnerability reporting"). Until it is enabled the "Report a vulnerability" button does not exist, and the policy in `SECURITY.md` and the contact link in `.github/ISSUE_TEMPLATE/config.yml` do not work. The agent cannot enable or confirm this.

## Accomplishments

- **Task 2:** `parseDevelopers` reads the `Handle | Alias | Area | Invited on` table and flags a row invalid for a non-GitHub handle (1 to 39 letters, digits, single hyphens, optional leading at-sign), an email address in any cell, or a placeholder word (`TODO`, `TBD`, `example`, `name here`). Duplicate handles (case-insensitive, at-sign ignored) count once and are reported. `checkAlpha({ root })` also fails for a missing `SECURITY.md`, a missing days number next to acknowledge, update or disclosure, a missing `ALPHA.md`, a missing issue template, or a form without a top-level `name:` or `body:`. `node scripts/check-alpha.mjs` prints one line per failure and exits 1. `ALPHA-DEVELOPERS.md` ships as an empty template with five blank rows. `alpha:check` exists only in the root `package.json`.
- **Task 3:** `SECURITY.md`, `ALPHA.md` (works, not built, how to report, expectations), three issue forms and `config.yml` (`blank_issues_enabled: false`, plus a link to the private advisory form), `docs/alpha.md`, two README lines (About the name note kept) and a link from `docs/start-here.md` so the new page is not an orphan.
- No personal names, emails or handles were written by the agent.

## Task Commits

| Commit | Subject |
|---|---|
| `7f38331` | `build: add a check for the invite-only developer list` |
| `f30e62a` | `docs: add the security policy, alpha guide and issue templates` |

Both commits are SSH-signed (`Good "git" signature`), DCO signed off, and pushed to `origin active-dev` (`abaf7d3..7f38331`, `7f38331..f30e62a`). Tests and implementation for Task 2 share one commit (the repository's precedent); no separate failing-test commit exists.

## Verification (exit codes, run on `f30e62a`)

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/lib/alpha.test.mjs` | 0 | 20/20 pass (includes email-in-cell, placeholder, duplicate, missing-file, template-key, timeline-number, CLI exit codes, shipped template, gate-only cases) |
| `node --test "scripts/lib/*.test.mjs"` | 0 | 49/49 pass |
| `npm run alpha:check` | 1 | Expected. Only failure printed: `0 of 5 to 10 developers` |
| Task 3 verify: `checkAlpha` on the repository, failures filtered for non-developer lines | 0 | Only `0 of 5 to 10 developers` remains |
| `npm run lint` | 0 | 1088 files |
| `npm run typecheck` | 0 | all workspaces |
| `npm run plan-ids:check` | 0 | pass |
| `npm run brand:check` | 0 | pass |
| `npm run test:route-policy` | 0 | 125 routes, 12/12 tests |
| `npm run docs:build` | 0 | VitePress build complete |
| `npm run docs:check` | 1 | Seven findings, all existing before this plan (six links that leave `docs/`, `media.md` orphan); identical output on `abaf7d3` (checked with the changes stashed). `docs/alpha.md` adds none |

## Deviations from Plan

1. **[Rule 3 - Blocking] Docs orphan.** `docs/alpha.md` would be an orphan page, which `docs:check` rejects. Added a short "The alpha" section with a link to `docs/start-here.md` (not in the plan's file list).
2. **Commit body line length.** The first commit attempt was rejected by commitlint (body line over 100 characters); rewrapped and committed. No hook was skipped.
3. **Issue form links.** A relative link to `SECURITY.md` does not work inside issue forms, so the forms link to the repository's `/security/policy` page. That page only exists once the owner enables private vulnerability reporting or the file is on the default branch.
4. **Biome formatting.** Biome formats root Markdown, so `ALPHA-DEVELOPERS.md` uses the formatter's wide table padding. The parser accepts any separator of three or more dashes.

**Total deviations:** 4 (1 Rule 3, 3 minor). **Impact:** none on scope.

## Not run

- Hosted CI (NOT RUN, per the verification model).
- `npm run ci:local` was not run for this plan; the plan's own verification and the listed checks were.
- No PostgreSQL suites were run: nothing here touches runtime, database or plugin code, and the `database-postgres` bundle hash did not change (no re-pin).
- Full `npm test` was not run; the script test directory was run as one process.
- GitHub private vulnerability reporting is not enabled or verified (owner step above).
- `ALPHA-DEVELOPERS.md` is empty by design; `alpha:check` exits 1 until the owner fills 5 to 10 handles.

## Next Phase Readiness

Ready for the release workflow plan. The phase gate should treat `alpha:check` exit 1 as a failure only after the owner has named developers; until then report it as an open owner step, not a pass.

## Self-Check: PASSED

- All created files exist; both commits are on `active-dev` and `origin/active-dev`, signed and DCO signed off; subjects are 72 characters or fewer.
- `scripts/ci-local.sh` and `scripts/stage.mjs` were not edited and never mention `alpha:check`. No dependency was added. No secret, `.env` file or credential was staged.
- STATE.md, ROADMAP.md and REQUIREMENTS.md were not edited, and the outer repository was not committed.

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Completed: 2026-12-06*

## Update (2026-12-06)

- The alpha minimum is now one developer, not five (D-16 amended by the owner). `MIN_DEVELOPERS = 1` and `MAX_DEVELOPERS = 10` in `scripts/lib/alpha.mjs`.
- `ALPHA-DEVELOPERS.md` lists the maintainer `jeenlabs` as the first developer, and `npm run alpha:check` now exits 0. The "0 of 5 to 10 developers" failure above is the original result and no longer applies.
- The repository is public and GitHub private vulnerability reporting is enabled, so the `SECURITY.md` reporting channel is live.
