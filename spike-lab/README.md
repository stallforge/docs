<!-- UNTESTED DRAFT -->
# Spike lab

This folder is a throwaway scratch workspace for small, measured experiments. It is not a product repository: nothing here is shipped, and nothing here carries a product or brand name.

Each experiment lives in its own folder (`spike-NN-SLUG` or `probe-X-SLUG`) with a `README.md`, a `run.mjs`, a `results.json` and a `VERDICT.md`. Shared code is in `lib/`, checking tools are in `tools/`, and the local database setup is in `infra/`.

Start with `RUNBOOK.md`. Every dependency and container image is listed in `DEPENDENCIES.md` with a reason before it is used.

Rules in one place:

- Node 26 on Linux only. Plain ES modules (`.mjs`), tests with `node --test`.
- Dependencies are exact-pinned and installed with `npm ci --ignore-scripts`.
- Secrets never go into a tracked file. The local database password is random per machine and lives in the ignored `.local/` folder. Provider credentials come from environment variables loaded from a file outside this folder.
- A check that could not run is reported as not run, never as passed.
