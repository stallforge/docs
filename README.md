# Stallforge planning and evidence

This repository holds the design documents, planning state, Cursor rules, and
spike-lab measurement evidence for Stallforge (working name). It is **not**
the product codebase.

## Layout

- `00-`…`11-*.md` — design baseline documents and the decision log
- `.planning/` — roadmap, requirements, phase state, and Phase 1 verdicts
- `spike-lab/` — spike harnesses, thresholds, results, and verdicts (evidence)
- `common-rules/` / `project-rules/` — always-on Cursor rule packs (linked from `.cursor/rules/`)
- Root `package.json` — husky + commitlint only (no product runtime)

## Product code

Application code lives in **sibling** repositories next to this folder
(for example `contracts`, `sdk`, `workspace`), never inside this repository.

## Branches

- `main` — protected released baseline (owner merges only)
- `active-dev` — all day-to-day work; small signed Conventional Commits with DCO

Never push secrets, `.env` files, or local credential paths.
