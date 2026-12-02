# Spike lab: common specification (read this first)

This file is shared by every plan in this phase. Each plan says which spike spec file to read next. Nothing here may be changed after a spike has produced a results file. If something looks wrong, stop and tell the owner.

## 1. Where things live, and the three path variables

- `DOCS` is the documents folder (the folder that contains `00-README.md`). `PHASE` is `$DOCS/.planning/phases/01-spike-lab-and-spec-hardening`. `LAB` is the scratch workspace `spike-lab/`, created as a sibling of the documents folder, outside it. Export all three in every shell: `export DOCS=... PHASE=... LAB=...`. Use only relative or variable-based paths. Never write an absolute path into a file.
- Target machine: Ubuntu 22.04 or 24.04 (or another Linux), Node 26.13.x (`node --version` must start with `v26`), Docker Engine with Compose v2, Python 3.10 or later (standard library only), git, curl, openssl. Windows is not a target. If a tool is missing, a spike that needs it exits with code 2 (not run). It never reports a pass.
- The lab is throwaway code (a scratch workspace, not a product repository) and must contain no brand strings (the list is in section 11). Only verdict files are copied back to `$PHASE/verdicts/`.

## 2. Engineering rules (apply to every task)

- Write the failing check first, watch it fail, then make it pass. Every check you write must fail before the change and pass after it. Do not use exact `grep -c` counts of 2 or more as checks.
- A check that depends on a tool or input that is not there (no Docker, no provider accounts, no Bun) is reported as **not run**, never as passed.
- Real dependencies, no mocks by default: PostgreSQL work runs against a real PostgreSQL 18 container; SQLite work uses the real `node:sqlite`.
- Never invent a default secret. Passwords for local containers and roles are random per run and never written into a tracked file. Provider credentials come from environment variables only and never appear in any file in the lab or the documents folder (see section 10).
- Pin every dependency exactly in `package.json` (no `^`, no `~`, no `latest`) with a committed lockfile. Install with `npm ci --ignore-scripts` after the first `npm install --ignore-scripts --save-exact`. Every package is listed in `$LAB/DEPENDENCIES.md` with a one-line reason before it is installed. Prefer Node built-ins.
- If the lab is kept under git (local only, never pushed to a public remote): Conventional Commits (`feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`), lowercase imperative summary of at most 72 characters, scope names code (a module), no trailing period. One logical change per commit. Never use `--no-verify`. Sign every commit; if signing is not configured, stop and tell the owner instead of committing unsigned.
- No plan, phase, task, requirement, decision or spike numbers in any git text (commit messages, bodies, branch names), and no such numbers or ids (`D-9`, `DX-09`, `spike 5`, `P-3`) in code, code comments or config files. Decision ids may appear only in the "Decisions this changes" section of a `VERDICT.md`, and in the single data file `tools/decisions-map.json` that `tools/write-verdict.mjs` reads to fill that section. Folder names that contain a number are fine.
- Do not guess a decision the plan does not state. Stop and ask the owner.
- Say plainly when something was not run, skipped or failed.

## 3. Lab layout

```
$LAB/
  README.md  RUNBOOK.md  DEPENDENCIES.md  package.json  package-lock.json  .gitignore  .nvmrc
  THRESHOLDS.json  THRESHOLDS.lock.json
  infra/        compose.yaml  pg-up.sh  pg-down.sh  node-container.sh
  lib/          env.mjs results.mjs evaluate.mjs stats.mjs rng.mjs lagmon.mjs loadgen.mjs pgtest.mjs  (+ *.test.mjs; use node:timers/promises for sleeping)
  tools/        lock-thresholds.mjs  verify-verdicts.mjs  check-no-brand.mjs  (+ *.test.mjs)
  lib-sdk/ lib-cutover/ lib-stock/   (shared code for the spikes named in their specs; created by those spikes)
  spike-NN-<name>/   README.md  run.mjs  (harness files)  thresholds.json  results.json  VERDICT.md
```

Spike folders and their names are fixed: `spike-01-plugin-load`, `spike-02-bundle-memory`, `spike-03-app-rebuild`, `spike-04-drain-swap`, `spike-05-cutover`, `spike-09-tenant-scoping`, `spike-10-stock-reservation`, `spike-12-money-vectors`, `spike-13-checkout-races`, `spike-14-outbox`, `spike-15-crash-matrix`, `spike-16-managed-pg`, `spike-17-slot-reality`, `spike-18-loopback`, plus three tooling probes `probe-a-ts6-alias`, `probe-b-rolldown`, `probe-c-bun-argon2`. Code is plain ES modules (`.mjs`) run with `node`; tests use `node --test`. Shared code used by two spikes lives in `$LAB/lib/` or a named `lib-<topic>/` folder, never imported across spike folders.

## 4. The spike folder contract

- `README.md` has exactly these headings: Hypothesis, Threshold (list the check ids from `thresholds.json`, never restate numbers differently), Method, How to run, Fallback.
- `thresholds.json` in the spike folder is the matching section of `$LAB/THRESHOLDS.json`, copied verbatim by `tools/lock-thresholds.mjs`; never hand-edited.
- `node spike-NN-<name>/run.mjs` runs the full spike. Flags: `--quick` runs a tiny smoke run for development; its results file is marked `"quick": true` and is never accepted as evidence. Exit codes: 0 = the run completed (the verdict is inside results.json, and a failing threshold is still exit 0), 1 = harness error, 2 = not run (missing tool or input, with `not_run` entries explaining why). It never exits 0 when something was not run.
- Randomized runs use the seeded generator in `lib/rng.mjs`; the seed is stored in results.json so a run can be replayed.
- A spike may have extra `*.test.mjs` files that prove the harness itself works (negative controls). Those tests are separate from the spike's pass or fail.

## 5. results.json (schema version 1)

```
{
  "schema_version": 1,
  "spike": "05",
  "quick": false,
  "run_id": "<utc timestamp + random hex>",
  "started_at": "<ISO UTC>", "finished_at": "<ISO UTC>",
  "seed": 12345,
  "thresholds_sha256": "<sha256 of the spike's thresholds.json section, canonical JSON>",
  "environment": { "<see section 7>": "..." },
  "metrics": { "<check id>": { "value": 20, "unit": "runs of 20" } },
  "checks": [ { "id": "...", "kind": "threshold|validity|informational", "op": "eq", "expected": 20, "observed": 20, "pass": true } ],
  "not_run": [ { "id": "<check id or step>", "reason": "<plain words>" } ],
  "mechanical_verdict": "PASS|FAIL|INVALID_HARNESS|NOT_RUN",
  "notes": [ "<short plain strings>" ]
}
```

`checks` are produced only by `lib/evaluate.mjs` from `thresholds.json` and `metrics`; a spike never computes pass itself. Values are numbers, booleans or short strings; no URLs, host names, user names or secrets.

## 6. Mechanical verdict and VERDICT.md

Mechanical verdict, in this order: any `not_run` entry for a required check, or a missing metric for a threshold or validity check -> `NOT_RUN`; any validity check failing -> `INVALID_HARNESS` (the harness was at fault; one retry is allowed); any threshold check failing -> `FAIL`; otherwise `PASS`. The judged verdict (`pass`, `fail` or `revised`) is set only by the owner's reviewer (Claude) after reading the folder; the executor writes `PENDING JUDGE` there.

`VERDICT.md` has exactly these headings, in this order: `# Verdict: spike NN <title>`, `## Hypothesis`, `## Threshold`, `## Method`, `## Environment`, `## Measured result` (a table with columns check id, kind, op, expected, observed, unit, pass: one row per check, every observed value copied from results.json), `## Verdict` (lines `Mechanical verdict: ...`, `Judged verdict: PENDING JUDGE`, `Retry: none` or `Retry: used, reason: <harness fault with evidence>`), `## Decisions this changes` (use the map in section 8; say "none yet, pending judge" if unsure), `## Fallback` (copy the pre-agreed fallback from section 9 and say whether it is triggered), `## Notes`. No "TBD" or "TODO" text.

Tool usage (built in the verdict-tooling plan): `node tools/lock-thresholds.mjs` copies `$PHASE/specs/thresholds.json` to `$LAB/THRESHOLDS.json` and writes `THRESHOLDS.lock.json` (per-spike SHA-256 of the canonical JSON of each section); `node tools/lock-thresholds.mjs --check` exits 1 if `THRESHOLDS.json` no longer matches the lock; `node tools/lock-thresholds.mjs --sync NN` writes spike NN's section to its folder as `thresholds.json`. `node tools/verify-verdicts.mjs --spike NN [--root DIR]` validates one spike folder (default root is `$LAB`; use `--root "$PHASE/verdicts"` for the copies handed back); `--require-ran` makes it exit 4 when the stored mechanical verdict is NOT_RUN or INVALID_HARNESS (a task is done only when the spike really ran; a FAIL is a valid, reported outcome). `--all` lists every expected spike and exits 3 if any is missing, so a skipped spike can never look like a pass. `node tools/write-verdict.mjs --spike NN` generates `VERDICT.md` from the spike's `README.md` (Hypothesis, Threshold, Method, Fallback sections are copied) and `results.json` (Environment, Measured result table, Verdict lines) and `tools/decisions-map.json` (Decisions this changes); the executor then adds only the `## Notes` text. After a spike finishes, copy its `README.md`, `results.json`, `VERDICT.md` and the extra evidence files named in its spec into `$PHASE/verdicts/<spike folder>/` and run `verify-verdicts` on the copy.

## 7. Environment record (D-06)

`lib/env.mjs` returns, and every results.json stores: CPU model and logical core count, total memory in MB, OS release and kernel, Node version, whether the process runs in a container, cgroup memory limit and cpu quota when present (`/sys/fs/cgroup/memory.max`, `cpu.max`), file system type and free space of the lab folder (`df -k` and `stat -f`), Docker version, PostgreSQL server version when used, and the git commit of the lab when it is a repository. `VERDICT.md` repeats these in `## Environment`.

## 8. Which decisions a spike changes (for `## Decisions this changes` only)

| Spike | Decisions and items it settles |
|---|---|
| 01 | D-25, D-26, the SDK facade (R-4) |
| 02 | D-9, HOT-04 restart-recommended threshold, R-15 |
| 03 | D-9, D-4, R-3, the Ajv under admin CSP question (P-23) |
| 04 | D-9, D-4, HOT-02, plugin reliability isolation (P-9) |
| 05 | D-24, SYS-07, R-16 |
| 09 | R-22, MTS-03, the SDK data API shape |
| 10 | CDM-05, COR-11, the SDK data API shape |
| 12 | CDM-01, CDM-04, P-4 |
| 13 | D-17, ORD-04, D-76, P-3 |
| 14 | D-17, KRN-07, P-5 |
| 15 | D-24, SYS-07, SYS-08, P-7 |
| 16 | R-14, KRN-12, P-8 |
| 17 | D-25, PLG-06, P-1 |
| 18 | D-25, D-37, P-15 |
| probe-a | D-2, D-14 |
| probe-b | D-49, the plugin template bundler |
| probe-c | SYS-10, AUT-01, D-85 |

## 9. Pre-agreed fallbacks (D-11)

On a failed threshold, the reviewer recommends adopting the fallback and the owner confirms in one line. One retry is allowed only if the harness, not the design, was at fault.

| Spike | Fallback if the threshold fails |
|---|---|
| 01 | Rework the facade shape in the SDK v0 plan. Nothing is built yet. |
| 02 | Lower the restart-recommended threshold; the real risk is live handles, not module bytes. |
| 03 | Restart-to-activate: persist state, exit, let the container restart policy boot through the same `buildApp(state)`. |
| 04 | Same as spike 03. The write gate stays for migration and maintenance mode. |
| 05 | Attach, write the boot record, restart. The copy is small and the boot path is the same code. |
| 09 | Leak: force row-level security from day one with a least-privilege runtime role, and give the SDK data API a scope parameter. Overhead only: keep app-layer predicate injection as the enforcement, with row-level security as a CI-verified backup. |
| 10 | Widen the restricted data API with a guarded conditional-update primitive. Never give the inventory plugin a private database back door. |
| 12 | Correct the rule or the vector, re-run. No product code uses the money rules until the vectors pass. |
| 13 | Serialize completion through a durable per-cart completion job with a single claimer instead of inline `completeCart`. |
| 14 | Switch the dispatcher to the transaction-id horizon variant; logical decoding stays a later option. The verdict is `revised`. |
| 15 | If the lag fails: mandatory audit pruning before the switch and a smaller copy chunk. If the matrix fails: fix the recovery rules and re-run (the expected outcomes stay as written first). |
| 16 | The switch accepts an operator-supplied direct URL and, where a provider forbids role creation, two operator-supplied role URLs. A direct URL is required for migration when a pooler is detected. |
| 17 | Fold every forced change into the SDK v0 plan. A private database path is the only true failure. |
| 18 | SDK areas that cannot pass plain data get a handle or chunked protocol in the SDK v0 plan. |
| probe-a | Run openapi-typescript from a separate package directory that pins the TypeScript 6 alias; document it. |
| probe-b | Pin esbuild 0.28.2 exactly and re-test; if neither is byte-identical, record that the registry verifies a rebuilt hash only with the pinned toolchain and path. |
| probe-c | Feature-detect and use scrypt where `crypto.argon2` is absent. |

## 10. Credentials and privacy

Provider connection strings exist only as environment variables loaded from a file outside `$LAB` and `$DOCS` (for example `~/.config/spike-lab/spike16.env`, mode 600). `.gitignore` in the lab ignores `.local/`, `*.env` and `*.pem`. `tools/verify-verdicts.mjs` fails when any file in a spike folder matches a connection-string pattern (`postgres://`, `postgresql://`), a `password=` assignment, or any value of an environment variable whose name contains `URL`, `PASS`, `SECRET` or `TOKEN`.

## 11. Brand rule

No file in `$LAB` may contain the project name or any candidate name. The forbidden literals (case-insensitive) are: `stallforge`, `commerce-os`, `commerce os`, `commerceos`. `tools/check-no-brand.mjs` scans the whole lab (excluding `node_modules`) and exits 1 on any hit. Spike code uses neutral names such as `host`, `sdk`, `plugin`.

## 12. Data and ports

PostgreSQL 18 runs from `$LAB/infra/compose.yaml`, bound to `127.0.0.1:55432` only, with `track_commit_timestamp=on` and `max_connections=300`. `infra/pg-up.sh` writes a random password to `$LAB/.local/pg.env` (mode 600) if absent, then starts the container and waits until it is healthy. Each PostgreSQL spike creates its own database named from the spike and run id and drops it at the end. `lib/pgtest.mjs` reads the URL from `SPIKE_PG_URL` or `.local/pg.env`; with neither, the spike exits 2.
