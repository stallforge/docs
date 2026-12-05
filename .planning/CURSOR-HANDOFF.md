# Cursor hand-off: build the Stallforge monorepo from scratch

Written 2026-12-05. Read this first, then `.planning/MONOREPO-OVERRIDE.md`. Where a plan task and the override disagree, the override wins.

## What you are building

ONE git monorepo `stallforge/stallforge-monorepo` (private first), built from the finished plans of Phases 2, 3, 4 and 4.1. The seven repos built earlier (runtime, plugin-sdk, contracts, cli, database-postgres, plugin-template, workspace) are **reference only**: read them for ideas, never merge them, never carry history over. Phase 1 (spike lab) is not rebuilt; `spike-lab/` and its verdicts are read-only evidence.

## Where things sit (decided 2026-12-05)

The workspace folder is `~/Projects/stallforge/` (the parent). It is two things at once:

- **The docs repo** `stallforge/stallforge-docs` (private, own git): `.planning/`, `00-README.md` to `11-discussion-history.md`, `agent-rules/`, `.cursor/rules/`, `.claude/rules/`, `spike-lab/`. These are the plans and rule sources. The folder is read-only for you except the summary files (see "What you may write back").
- **The tool root**: `.claude/`, `.cursor/`, `.agents/`, `.codex/`, `.impeccable/`, `.trail/`, `graft/`, `skills-lock.json`, `structure.txt`. GSD, trail and skills live here. They are ignored by the docs repo and are not part of any repo.
- **The monorepo** `stallforge/stallforge-monorepo` is created by plan `02-00` as the sub-folder `~/Projects/stallforge/stallforge-monorepo/` with its own git. The docs repo ignores it (`stallforge-monorepo/` is in the parent `.gitignore`). Never `git add` monorepo files from the parent, and never commit planning files inside the monorepo.

Repo names: `stallforge/stallforge-docs` (planning, private), `stallforge/stallforge-monorepo` (the monorepo, private first), `stallforge/plugin-registry` (later, holds signing keys), community plugins `stallforge-plugin-<name>` (much later). Old repos are not renamed; archive them after the first monorepo publish.

The monorepo gets its own tracked `.trail/` (learnings travel with the code). The parent `.trail/` stays tool-local and ignored. Install the trail hook only if the owner says yes.

Do NOT copy or create in the docs repo: `node_modules/`, `.gsd-graph/`, `ECC-main/`, `medusa-develop/`, `monorepo-handoff/`.

## Build order

1. Start with `02-platform-contracts-and-sdk-v0/02-00-PLAN.md` (monorepo bootstrap).
2. Then the plans in numeric order: `02-01` to `02-08`, `03-01` to `03-16`, `04-01` to `04-12`, `04.1-01` to `04.1-05`. Plans marked REPLACED (`02-07` entirely, and Task 1 of `02-01`) are skipped.
3. One plan at a time. Read one task at a time: the plan files are very large (up to 233 KB), so use search to find the task, read that slice, build it, run its checks, then move on. Low effort and small steps are preferred. At most 4 agents at once.

## Where to stop and wait for the owner

`02-00` contains stops. Do not continue past them without a written yes:

1. Before the first `npm install`: show the package list and wait for approval.
2. Before creating `stallforge/stallforge-monorepo` on GitHub and before the first push.
3. Before anything that publishes. **Never publish to npm.** There is no npm token in any workflow; the publish job stays switched off until the owner re-points the trusted publishers and sets `RELEASE_ENABLED`.

Also ask the owner for the GitHub login to put in CODEOWNERS.

## Rules that apply every time

- The rule files in `.cursor/rules/` apply: commits (conventional format, DCO sign-off, no plan, phase, requirement or decision numbers in git text), two-branch model, hardening of workflows, Biome pre-commit hook, no `--no-verify`.
- The monorepo contains **no plan, phase, requirement or decision numbers** anywhere (code, comments, commit messages, docs). The planning documents stay in a separate private docs repo.
- Tests: test first for code with logic; recorded fakes behind the plugin slot instead of mocks; every test streams live detailed logs; every test registers cleanup the moment it creates something (containers, databases, temp folders), labeled `stallforge-test=<run-id>`; long runs are split into stages. Run the sweeper before and after, and treat any leftover as a failure. Before saying a task is done, run the local CI wrapper `scripts/ci-local.sh`. A tool or Docker that is missing is reported as NOT RUN, never as passed.
- The test kit stays in plugin-sdk as `@stallforge/plugin-sdk/testkit`. Do not create a separate testkit package.
- Names: the product is Stallforge. npm scope `@stallforge` is registered and kept. There is no domain.

## What you may write back

Write only `<plan>-SUMMARY.md` (and a VERIFICATION file if the plan asks) into that plan's folder, plus the code in the monorepo. **Never edit** `PLAN.md`, `CONTEXT.md`, ROADMAP, REQUIREMENTS, STATE, the decision log or the rule sources: an earlier copy from Cursor overwrote planning edits. If a plan is wrong, say so in the summary under "Plan problems" and keep going with the smallest safe fix. The owner copies summaries back to the planning folder.

## First message to paste into Cursor

> Work from `~/Projects/stallforge/` (the docs repo and tool root). The monorepo goes in `./stallforge-monorepo/`. Read `.planning/CURSOR-HANDOFF.md`, then `.planning/MONOREPO-OVERRIDE.md`. Build the plan `02-platform-contracts-and-sdk-v0/02-00-PLAN.md` one task at a time (read a task slice, build it, run its checks). Stop at every owner stop and wait for my written yes. Do not install, push or publish before that. Write `02-00-SUMMARY.md` when done and list anything the plan got wrong.

## Owner checklist (not done yet)

1. Re-point the npm trusted publishers of contracts, plugin-sdk and cli to `stallforge/stallforge-monorepo` and the monorepo release workflow (interactive 2FA); then set the `RELEASE_ENABLED` repository variable.
2. Deprecate (pointing to the CLI) or remove `plugin-template` and the other old packages on npm. Versions already used can never be reused: contracts 0.3.0, plugin-sdk 0.3.0, cli 0.1.0, plugin-template 0.1.0. The first monorepo versions are contracts 0.4.0, plugin-sdk 0.4.0, cli 0.2.0.
3. Decide where the generated SDK client lives.
4. Docs repo: DONE as decided (parent folder is the docs repo, named `stallforge/stallforge-docs`). Owner runs the folder move once and pushes it privately when ready.
5. Create the plugin registry repository `stallforge/plugin-registry` (it holds the signing keys), later.
6. Archive (do not delete) the old repos after the first monorepo publish.
7. Verify the action SHAs, the tool pins (actionlint, zizmor, act, Changesets) and the Biome rule names against Biome 2.6.9; all are marked "verify" in `02-00`.
