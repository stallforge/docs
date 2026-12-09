<!-- UNTESTED DRAFT -->
# Runbook

Everything below runs in bash on Ubuntu 22.04 or 24.04 (or another Linux). Windows is not a target.

## 1. Prerequisites (run each command and read the output)

```bash
node --version            # must start with v26
docker compose version    # Compose v2 must be present
python3 --version         # 3.10 or later
openssl version
git --version
curl --version
```

If one of these is missing, install it first. A spike that needs a missing tool exits with code 2 (not run) and never reports a pass.

## 2. Set the three path variables (in every new shell)

```bash
export DOCS=/path/to/the/documents/folder
export PHASE="$DOCS/.planning/phases/01-spike-lab-and-spec-hardening"
export LAB=/path/to/the/spike-lab/folder
cd "$LAB"
```

## 3. Install (only after the owner has approved the dependency ledger)

```bash
cd "$LAB"
npm ci --ignore-scripts
```

The very first install on a new lab is `npm install --ignore-scripts --save-exact`, which writes `package-lock.json`; every later install is `npm ci --ignore-scripts`. No install script ever runs.

## 4. Lock the thresholds (once, before any spike runs)

```bash
cd "$LAB"
export PHASE
node tools/lock-thresholds.mjs
node tools/lock-thresholds.mjs --check
```

Never change a value in `THRESHOLDS.json` after a results file exists.

Sections added after the first lock use `tools/extend-thresholds.mjs --apply`, which proves every earlier section hash is unchanged before rewriting the lock. Keep `--force` on `lock-thresholds` reserved for the owner.

## 5. Start and stop PostgreSQL 18

```bash
cd "$LAB"
bash infra/pg-up.sh      # creates .local/pg.env with a random password on the first run, then starts the container on 127.0.0.1:55432
bash infra/pg-down.sh    # stops the container and removes its data
```

The connection settings are in `.local/pg.env` (mode 600). Never print, copy or commit that file. To use it in a shell without printing it:

```bash
set -a; . .local/pg.env; set +a
```

## 6. Run one spike

```bash
cd "$LAB"
node spike-NN-SLUG/run.mjs --quick     # tiny smoke run; its results are marked quick and are never evidence
node spike-NN-SLUG/run.mjs             # the full run
node tools/write-verdict.mjs --spike NN  # writes VERDICT.md from README.md and results.json
```

### Evidence-backed spikes (8 and 11)

Spikes 8 and 11 do not measure in the lab. They read a producer JSON file from `$EVIDENCE_DIR` (`spike-08.json` / `spike-11.json`). The contract, keys and control meaning are written once in [EVIDENCE.md](EVIDENCE.md). Producers write only when that variable is set. The harness recomputes every locked metric; a missing file exits 2 with not-run entries and never a pass.

Memory-limited runs use the container wrapper, for example a 512 MB limit:

```bash
bash infra/node-container.sh 512m spike-02-bundle-memory/run.mjs
```

In these commands, `NN` is the two-digit spike number and `SLUG` is the rest of the folder name (for example `bundle-memory`).

Set `SPIKE_NODE_NETWORK=host` before the wrapper when the spike must reach PostgreSQL on loopback.

## 7. Exit codes of every spike

| Code | Meaning |
|---|---|
| 0 | The run completed. The verdict is inside `results.json`; a failing threshold is still exit 0. |
| 1 | Harness error (a bug in the lab code or a bad option). |
| 2 | Not run: a tool or input was missing; `not_run` entries in `results.json` say why. |

Exit codes of `tools/verify-verdicts.mjs`: 0 valid, 1 invalid, 3 a spike folder is missing (with `--all`), 4 the spike did not really run (with `--require-ran`).

## 8. Hand results back

Copy only these files of a finished spike folder into the verdicts folder, plus any extra evidence files named in the spike's README, then validate the copy:

```bash
mkdir -p "$PHASE/verdicts/spike-NN-SLUG"
cp spike-NN-SLUG/README.md spike-NN-SLUG/results.json spike-NN-SLUG/VERDICT.md "$PHASE/verdicts/spike-NN-SLUG/"
node tools/verify-verdicts.mjs --spike NN --root "$PHASE/verdicts"
```

## 9. The not-run rule

A spike that was skipped, or that could not run, is reported as not run (exit code 2, a `not_run` entry, verdict NOT_RUN). It is never reported as passed. `node tools/verify-verdicts.mjs --all` lists every expected spike and exits 3 while any folder is missing.

## 10. Commit rules (only if the lab is kept under local git)

Conventional Commits (`feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`), a lowercase imperative summary of at most 72 characters, a scope that names code, no trailing period, one logical change per commit. Never add a public remote, never use `--no-verify`, and sign every commit; if signing is not configured, stop and tell the owner instead of committing unsigned. No plan, phase, task, requirement, decision or spike numbers in any git text.
