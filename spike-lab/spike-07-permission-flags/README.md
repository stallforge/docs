# spike-07-permission-flags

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

## How to run

```bash
cd "$LAB"
export RUNTIME_SRC=/path/to/runtime/src
node spike-07-permission-flags/run.mjs --quick
node --test spike-07-permission-flags/probe.test.mjs
node spike-07-permission-flags/run.mjs
node tools/write-verdict.mjs --spike 07
node tools/verify-verdicts.mjs --spike 07 --require-ran
```

Record the runtime source folder git commit in the verdict Notes after the run.

## Fallback

If any attempt is not denied, the child path is refused for community plugins until the runner plan adds the missing flag or drops the claim; the project then relies on review for that class of plugin. If the spin kill is slower than one second, lower the heartbeat silence limit or accept the measured number with the judge's approval. A FAIL stands for the judge; do not change thresholds or harness numbers to fit.
