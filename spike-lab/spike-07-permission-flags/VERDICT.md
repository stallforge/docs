# Verdict: spike 07 Child process: permission flags and supervision

## Hypothesis
A child started with the permission model, an empty environment and five exact file grants cannot read other files, write, use the network, spawn, start workers, load addons or evaluate strings, a spinning child is killed quickly, and Node below 25 refuses the path. The permission model is a seat belt (guardrail); this spike does not claim a sandbox.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `s07.denied_attempt_ratio`
- `s07.env_names_visible`
- `s07.spin_kill_ms`
- `s07.allowed_read_paths`
- `s07.read_grants_that_are_folders`
- `s07.node24_path_refused`
- `s07.node24_in_process_supported`
- `s07.attempt_kinds` (validity)
- `s07.control_allowed_ratio` (validity)
- `s07.unsupervised_spin_still_running` (validity)
- `s07.node_major` (validity)
- `s07.parent_signal_reachable` (informational)
- `s07.heap_cap_mb` (informational)
- `s07.network_connections_seen_by_server` (informational)

## Method
1. Load the real supervisor, gate and node policy from the folder named in `RUNTIME_SRC`. A missing variable writes not-run results and exits 2.
2. Copy `probe-bundle.mjs` into a fresh temp folder with a sibling file that is not granted. Start a loopback net server that counts connections.
3. For each of the sixteen attempt kinds, call `probe` through a supervised child. An attempt is denied when `eval_string` / `new_function` return `EvalError`, `fetch_loopback` threw, or every other kind returns `ERR_ACCESS_DENIED`; for `net_connect` and `fetch_loopback` the local server must also see no new connection.
4. Control: fork `control.mjs` with no permission flags and the same arguments; every attempt must be allowed (for `addon_dlopen`, `ERR_DLOPEN_FAILED` counts as allowed because the loader was reached). This proves denials come from the flags.
5. Call `envNames` through the supervised child; count visible environment names (expect zero).
6. Spin: call `spin` with default heartbeat limits; the rejection must carry `details.reason` blocked; record elapsed milliseconds. Separately, an unsupervised spinning child must still be running after 1,500 ms.
7. Record `stats().read_paths` length and how many of those paths are directories.
8. Check `childPathStatus({ version: '24.15.0', allowed: true })` refuses with `node_too_old` while `assessNode({ version: '24.15.0' }).supported` is true.
9. Informational: `parentSignal` reachability, default heap cap, connections seen by the loopback server. Clean up every file the control wrote.

This spike measures a guardrail, not a sandbox. A same-user child can still signal its parent; the container runs non-root.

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
- fs_free_mb: 16861
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 5be9589ff2d136fba2fa447d549186ddc3de85ba

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s07.denied_attempt_ratio | threshold | eq | 1 | 1 | ratio | true |
| s07.env_names_visible | threshold | eq | 0 | 0 | names | true |
| s07.spin_kill_ms | threshold | lte | 1000 | 558.60063 | ms | true |
| s07.allowed_read_paths | threshold | lte | 5 | 5 | paths | true |
| s07.read_grants_that_are_folders | threshold | eq | 0 | 0 | paths | true |
| s07.node24_path_refused | threshold | eq | true | true | bool | true |
| s07.node24_in_process_supported | threshold | eq | true | true | bool | true |
| s07.attempt_kinds | validity | gte | 14 | 16 | kinds | true |
| s07.control_allowed_ratio | validity | eq | 1 | 1 | ratio | true |
| s07.unsupervised_spin_still_running | validity | eq | true | true | bool | true |
| s07.node_major | validity | gte | 25 | 26 | major version | true |
| s07.parent_signal_reachable | informational | record | null | true | bool | true |
| s07.heap_cap_mb | informational | record | null | 128 | MB | true |
| s07.network_connections_seen_by_server | informational | record | null | 0 | connections | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-17
- D-18
- D-101
- TRU-02
- SEC-59

## Fallback
If any attempt is not denied, the child path is refused for community plugins until the runner plan adds the missing flag or drops the claim; the project then relies on review for that class of plugin. If the spin kill is slower than one second, lower the heartbeat silence limit or accept the measured number with the judge's approval. A FAIL stands for the judge; do not change thresholds or harness numbers to fit.

Fallback triggered: no

## Notes
- Runtime source folder git commit: 0a2a5ae517ad7666e12476fc462fbc592889fbf7
- parent_signal_reachable=true (informational): a same-user child can signal its parent; the container runs non-root
- Permission model is a seat belt (guardrail), not a sandbox
- addon_dlopen under flags returned ERR_DLOPEN_DISABLED (counted as denied)
