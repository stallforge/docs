# Verdict: spike 11 Registry: signed install, upgrade, detach and revoke end to end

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

## Environment
- cpu_model: 12th Gen Intel(R) Core(TM) i7-1255U
- cpu_cores: 12
- memory_total_mb: 15218
- os_name: Ubuntu 26.04.1 LTS
- os_release: 7.0.0-44-generic
- kernel: Linux 7.0.0-44-generic
- arch: x64
- node_version: v26.13.0
- in_container: false
- cgroup_memory_limit_mb: null
- cgroup_cpu_max: null
- cgroup_cpu_quota_cores: null
- fs_type: ext2/ext3
- fs_free_mb: 15595
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 492eea7fd5597bab98f2e3cee9d1fd5f2a6afb7c

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s11.happy_steps_passed_ratio | threshold | eq | 1 | 1 | ratio | true |
| s11.refusals_ratio | threshold | eq | 1 | 1 | ratio | true |
| s11.writes_before_verify | threshold | eq | 0 | 0 | files | true |
| s11.install_scripts_run | threshold | eq | 0 | 0 | scripts | true |
| s11.data_kept_after_detach | threshold | eq | true | true | bool | true |
| s11.revoked_critical_auto_disabled | threshold | eq | true | true | bool | true |
| s11.happy_steps_total | validity | eq | 7 | 7 | steps | true |
| s11.refusal_cases_total | validity | gte | 7 | 14 | cases | true |
| s11.tamper_changed_bytes_cases | validity | gte | 3 | 4 | cases | true |
| s11.install_ms | informational | record | null | 541 | ms | true |
| s11.bundle_kb | informational | record | null | 2.2 | KB | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-22
- PLD-09
- PLD-12
- UPG-02
- HOT-04

## Fallback
If a refusal case writes a file, the verify-before-write order is wrong and the install is not shipped. A bundle that runs an install script is refused at the registry gate.

Fallback triggered: no

## Notes
