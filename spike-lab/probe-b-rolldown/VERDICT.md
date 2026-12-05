# Verdict: spike probe-b Rolldown byte-identical output across clean rebuilds

## Hypothesis
Rolldown 1.3.4 produces byte-identical single-file ESM output from the same source across clean rebuilds, including a different absolute checkout path.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `pb.rebuild_hash_identical`
- `pb.clean_rebuilds` (validity)
- `pb.different_absolute_path_included` (validity)
- `pb.differing_bytes` (informational)

## Method
A sample plugin has six small TypeScript source files and one vendored local module, built by `build.mjs` to a single minified `index.mjs` with source maps off. `run.mjs` does three clean rebuilds: in this folder; in a fresh copy at a different, longer absolute path; and in this folder again after deleting `node_modules` and reinstalling with `npm ci --ignore-scripts`, with `TZ` and `LC_ALL` changed and file modification times reset. It compares the SHA-256 of the three outputs. It also records, informationally, the same comparison with source maps on.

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
- fs_free_mb: 23974
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: c9618ad918087b981e16c56bf0853e54b2735915

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| pb.rebuild_hash_identical | threshold | eq | true | true | bool | true |
| pb.clean_rebuilds | validity | gte | 3 | 3 | rebuilds | true |
| pb.different_absolute_path_included | validity | eq | true | true | bool | true |
| pb.differing_bytes | informational | record | null | 0 | bytes | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-49
- the plugin template bundler

## Fallback
Pin esbuild 0.28.2 exactly and re-test; if neither is byte-identical, record that the registry verifies a rebuilt hash only with the pinned toolchain and path.

Fallback triggered: no

## Notes
