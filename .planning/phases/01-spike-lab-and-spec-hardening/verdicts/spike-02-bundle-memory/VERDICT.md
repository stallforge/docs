# Verdict: spike 02 Memory and live handles per loaded bundle hash (Node only)

## Hypothesis
Loading 50 distinct versions of a typical plugin bundle (each activated, disposed and dropped) grows resident memory by less than 5% of a 512 MB container limit, and a disposed plugin leaves zero live handles.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `s02.rss_growth_pct_of_limit`
- `s02.live_handles_after_dispose_max`
- `s02.container_memory_limit_mb` (validity)
- `s02.distinct_versions_loaded` (validity)
- `s02.leaky_control_handles_detected` (validity)
- `s02.typical_bundle_size_kb` (validity)
- `s02.growth_per_version_kb`, `s02.restart_recommended_after_versions`, `s02.rss_growth_pct_large_bundle` (informational)

## Method
1. `make-bundle.mjs` generates a single-file ES module bundle of a chosen size (typical 250 KB, large 1 MB) from many distinct functions, constant tables and strings, each version with its own embedded label so its SHA-256 differs. Bundles are written to `plugins/<name>/<sha256>.mjs` in a temporary folder and loaded with a dynamic import of the file URL. A path is never imported twice.
2. Each bundle exports `activate(ctx)`, which creates a repeating timer, a long one-shot timer, a `net` server on port 0 on loopback, an emitter listener on a shared host emitter and an `AbortSignal` listener, and returns `{ dispose }`. `dispose()` releases all five. A leaky variant has a `dispose()` that does nothing and is only a negative control.
3. The run happens in the container from `infra/node-container.sh 512m` (hard memory limit, lab mounted read-only, output folder writable, `--expose-gc`). The harness reads the cgroup limit and refuses to produce evidence unless it is 512 MB.
4. Measurement: warm up with three versions, dispose them, force garbage collection three times and record baseline RSS. For each of 50 distinct versions: activate, dispose, drop all references and compare `process.getActiveResourcesInfo()` plus the host listeners with the baseline. After all 50: force collection three times and record the final RSS. Growth percentage is (final minus baseline) over the limit times 100. The run repeats once with the 1 MB bundle for the informational figure. The restart-recommended number is the count of versions after which growth would reach 5% of the limit.

## Environment
- cpu_model: 12th Gen Intel(R) Core(TM) i7-1255U
- cpu_cores: 12
- memory_total_mb: 15218
- os_name: Debian GNU/Linux 13 (trixie)
- os_release: 7.0.0-44-generic
- kernel: Linux 7.0.0-44-generic
- arch: x64
- node_version: v26.13.0
- in_container: true
- cgroup_memory_limit_mb: 512
- cgroup_cpu_max: max 100000
- cgroup_cpu_quota_cores: null
- fs_type: ext2/ext3
- fs_free_mb: 23444
- docker_version: null
- git_commit: null

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s02.rss_growth_pct_of_limit | threshold | lt | 5 | 19.02 | percent of container memory limit | false |
| s02.live_handles_after_dispose_max | threshold | eq | 0 | 0 | handles | true |
| s02.container_memory_limit_mb | validity | eq | 512 | 512 | MB | true |
| s02.distinct_versions_loaded | validity | eq | 50 | 50 | versions | true |
| s02.leaky_control_handles_detected | validity | gte | 1 | 5 | handles | true |
| s02.typical_bundle_size_kb | validity | gte | 200 | 256 | KB | true |
| s02.growth_per_version_kb | informational | record | null | 1994.4 | KB | true |
| s02.restart_recommended_after_versions | informational | record | null | 13 | versions | true |
| s02.rss_growth_pct_large_bundle | informational | record | null | 38.69 | percent of container memory limit | true |

## Verdict
Mechanical verdict: FAIL
Judged verdict: fail - RSS growth still above threshold after settle wait; live handles after dispose are now 0. Pre-agreed fallback: Lower the restart-recommended threshold; the real risk is live handles, not module bytes.
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-9
- HOT-04 restart-recommended threshold
- R-15

## Fallback
Lower the restart-recommended threshold; the real risk is live handles, not module bytes.

Fallback triggered: yes, because a threshold failed (the judge confirms)

## Notes
Re-run after await sleep(10) following tick() before snapshotHandles (main loop and leaky control). Growth and handles reported separately: s02.rss_growth_pct_of_limit=19.02 (still FAIL); s02.live_handles_after_dispose_max=0 (now PASS). Handle false positive was a harness fault (dispose cleanup not visible until an extra timer turn). RSS growth remains a real effect of retained module bytes under the 512 MB limit.

