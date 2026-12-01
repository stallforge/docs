# Common rules (use on any project)

Written 2026-12-01. These are the project-neutral parts of the owner's earlier Cursor rules and git tooling (the folders `cursor/` and `git-tooling/` in the parent folder, which belong to a different project and are left untouched). They give the same way of working on every project.

## Naming convention

- `common-*` : rules that apply to every project. Never edit them for one project; improve them here and copy again.
- `project-<name>-*` : rules for one project only (for example `project-commerce-os-context.mdc`). They live with the project, are copied only into that project's repositories, and win over a common rule if they conflict.

## How to apply to a new project

1. Copy `.cursor/rules/common-*.mdc` and `git-tooling/` into the code repository (the hook goes at `.husky/commit-msg`, `commitlint.config.cjs` at the root).
2. Copy `project-TEMPLATE-context.mdc` to `project-<name>-context.mdc` and fill it in: what is being built, decisions already made, version pins, required test suites, the do-not-guess list and the build order. Add more `project-<name>-*.mdc` files only if the project needs them.
3. In `commitlint.config.cjs`, set `REQUIRE_DCO` and `PROJECT_ID_PATTERNS` if the project needs them (the project file says which).
4. Install commitlint and Husky, turn on SSH commit signing, and protect `main`.

The planning documents stay outside the code repository, so nothing in git may point at plan, phase, task, requirement or decision numbers.

## What is here

| File | Purpose |
|---|---|
| `.cursor/rules/common-working-agreement.mdc` | Always-on: dev loop, git summary, always-rules |
| `.cursor/rules/common-git-commits.mdc` | Commit format, signing, hygiene, fixups |
| `.cursor/rules/common-branches-and-releases.mdc` | Two-branch model, promotion checklist, PR notes, releases |
| `.cursor/rules/common-testing.mdc` | Test-first, real dependencies, Playwright, test data, production build |
| `.cursor/rules/project-TEMPLATE-context.mdc` | Per-project template (copy and rename) |
| `git-tooling/commitlint.config.cjs` | Conventional Commits, no plan numbering, optional DCO and id patterns |
| `git-tooling/commit-msg` | Husky hook that runs commitlint |

Commerce OS's project-specific file is in `../project-rules/commerce-os/.cursor/rules/`.

Keep the `common-rules` folder in its own repository or a personal folder outside any project, so every project copies the same version.
