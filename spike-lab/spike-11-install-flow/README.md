# spike-11-install-flow

## Hypothesis

The install flow completes its seven steps, refuses every tampered or invalid case without writing a file, runs no install script, keeps data on detach, and disables a revoked critical plugin without admin action.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s11.happy_steps_passed_ratio`
- `s11.refusals_ratio`
- `s11.writes_before_verify`
- `s11.install_scripts_run`
- `s11.data_kept_after_detach`
- `s11.revoked_critical_auto_disabled`
- `s11.happy_steps_total` (validity)
- `s11.refusal_cases_total` (validity)
- `s11.tamper_changed_bytes_cases` (validity)
- `s11.install_ms` (informational)
- `s11.bundle_kb` (informational)

## Method

1. A producer outside this lab runs the install flow end to end (fetch index, verify, fetch bundle, verify, review capabilities, install, activate), plus refusal cases, detach and revocation.
2. When `EVIDENCE_DIR` is set, the producer writes `spike-11.json` in the format in [EVIDENCE.md](../EVIDENCE.md). This harness never installs a plugin itself.
3. `run.mjs` validates the file, recomputes every locked metric from the raw rows (a refused case counts only when no file was written; step and case names must be unique), and writes `results.json`. A missing file is NOT_RUN with exit 2. Fewer than three changed-byte refusal cases is INVALID_HARNESS.
4. The changed-byte refusal cases prove the harness saw real tamper attempts, not empty stubs.

## How to run

```bash
cd "$LAB"
export EVIDENCE_DIR=<folder with spike-11.json>
node spike-11-install-flow/run.mjs
node tools/write-verdict.mjs --spike 11
```

## Fallback

If a refusal case writes a file, the verify-before-write order is wrong and the install is not shipped. A bundle that runs an install script is refused at the registry gate.
