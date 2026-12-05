# Common rules (use on any project)

Written 2026-12-01. These are the project-neutral parts of the owner's earlier Cursor rules and git tooling (the folders `cursor/` and `git-tooling/` in the parent folder, which belong to a different project and are left untouched). They give the same way of working on every project.

## Naming convention

- `common-*` : rules that apply to every project. Never edit them for one project; improve them here and copy again.
- `project-<name>-*` : rules for one project only (for example `project-stallforge-context.mdc`). They live with the project, are copied only into that project's repositories, and win over a common rule if they conflict.

## How to apply to a new project

1. Copy `.cursor/rules/common-*.mdc` and `git-tooling/` into the code repository (the hook goes at `.husky/commit-msg`, `commitlint.config.cjs` at the root).
2. Copy `templates/project-TEMPLATE-context.mdc` to `project-<name>-context.mdc` and fill it in: what is being built, decisions already made, version pins, required test suites, the do-not-guess list and the build order. Add more `project-<name>-*.mdc` files only if the project needs them.
3. In `commitlint.config.cjs`, set `REQUIRE_DCO` and `PROJECT_ID_PATTERNS` if the project needs them (the project file says which).
4. Install commitlint and Husky, turn on SSH commit signing, and protect `main`.

The planning documents stay outside the code repository, so nothing in git may point at plan, phase, task, requirement or decision numbers.

## Rule format

Each rule in the added rule files states a trigger, the rule and a concrete check (what to run, what pass and failure look like), then three lines: `Origin`, `Enforced by` and `Related`. `Origin` has one of three forms: `own`, `informed by ECC-main/<path>`, or `adapted from ECC-main/<path>: <what changed>`. The full local run goes through the project's fixed wrapper script, which agents run and never edit.

## What is here

| File | Purpose |
|---|---|
| `.cursor/rules/common-working-agreement.mdc` | Always-on: dev loop, git summary, always-rules |
| `.cursor/rules/common-git-commits.mdc` | Commit format, signing, hygiene, fixups |
| `.cursor/rules/common-branches-and-releases.mdc` | Two-branch model, promotion checklist, PR notes, releases |
| `.cursor/rules/common-testing.mdc` | Test-first, real dependencies, Playwright, test data, production build, plus TEST-03 to TEST-08 (independent tests, coverage as information only, recorded fakes, done gate through the wrapper) |
| `.cursor/rules/common-test-resources.mdc` | Live detailed test logs, mandatory labeled cleanup, sweeper, leak check, resource summary |
| `.cursor/rules/common-git-hygiene.mdc` | Extra git hygiene: artifacts, PR basis, review readiness, trailers, reverts |
| `.cursor/rules/common-security.mdc` | Secrets, input, queries, output, auth, errors and log redaction, vulnerability response |
| `.cursor/rules/common-typescript.mdc` | Strict types, no any, boundary validation, errors, plus one shared Biome setup, pre-commit hook and zero warnings |
| `.cursor/rules/common-code-review.mdc` | Review order, severity, silent failures, async checks, who reviews in a solo project |
| `.cursor/rules/common-architecture.mdc` | Contract first, ports and adapters, boundary validation |
| `.cursor/rules/common-docs.mdc` | One source of truth, docs with code, append-only decision records, no planning ids, link check |
| `.cursor/rules/common-agents.mdc` | Search first and sliced reads, untrusted text, file ownership, never bypass a hook, session handoff |
| `.cursor/rules/common-ci-supply-chain.mdc` | Pinned actions, least privilege, dependency legitimacy, lockfile installs, publish job, actionlint and zizmor before pushing |
| `UPSTREAM.md` | Manifest of the ECC files read, with hashes, the rules they informed or were adapted into, status and reasons, plus own rule ids and retired rule ids |
| `templates/project-TEMPLATE-context.mdc` | Per-project template (copy and rename) |
| `git-tooling/commitlint.config.cjs` | Conventional Commits, no plan numbering, optional DCO and id patterns |
| `git-tooling/commit-msg` | Husky hook that runs commitlint |

Stallforge's project-specific files are in `../.cursor/rules/`: `project-stallforge-context.mdc`, `project-stallforge-ci.mdc`, `project-stallforge-security.mdc`, `project-stallforge-typescript.mdc`, `project-stallforge-architecture.mdc` and `project-stallforge-testing.mdc` (the accepted testing model; the owner confirmed it on 2026-12-05).

Keep the `agent-rules` folder in its own repository or a personal folder outside any project, so every project copies the same version.

## Where the rules live

Edit rules only in `.cursor/rules/`, then regenerate `.claude/rules/` the same way:

- Each `.mdc` becomes a `.md` with the same base name, and the body stays unchanged.
- `description` stays. A `globs: a,b,c` line becomes a `paths:` list with one quoted item per glob. `alwaysApply` is dropped. A file without globs keeps only `description`.

The monorepo rule copies are made by the monorepo bootstrap plan (`02-00`), not from this folder. The rule IDs and the ECC manifest rules in `UPSTREAM.md` still apply. The rule folders from the earlier layout no longer exist.
