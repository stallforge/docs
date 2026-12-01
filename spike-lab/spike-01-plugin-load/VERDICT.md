# Verdict: spike 01 Plugin load, one capability check, harness test

## Hypothesis
A plugin described only by a manifest can be loaded by a small loader that gives it a facade holding only its declared capabilities. A call outside the declaration is rejected and audited, and the plugin's own tests run unchanged in a test harness.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `s01.hello_plugin_loaded`
- `s01.undeclared_call_rejected`
- `s01.undeclared_call_audited`
- `s01.harness_test_exit_code`
- `s01.malformed_manifests_rejected` (validity)

## Method
1. `../lib-sdk/` holds the stand-in SDK: manifest schema (Ajv2020, strict), loader, capability facade, audit store on `node:sqlite` (STRICT table, foreign keys on), fake host, and the direct and loopback transports.
2. `plugin-hello/` declares only `events:emit` and `events:subscribe`. It subscribes to `ping` by handler name and emits `pong`. An exported `tryUndeclared(sdk)` calls `sdk.network.fetch`, which is not declared.
3. `harness.mjs` loads the plugin against the fake host and runs the plugin's own `*.test.mjs` with `node --test` in a child process, returning that exit code.
4. `run.mjs` measures: hello active, the undeclared call rejected, exactly one audit row naming the plugin and capability, the harness exit code, and five malformed manifests (missing name, bad semver version, unknown capability, extra top-level property, `network` without `network:fetch`) all rejected.
5. `negative-control.test.mjs` copies the SDK stand-in, removes the capability check from the facade copy, and shows the audit check then fails. It is a harness proof and not part of the verdict.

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
- fs_free_mb: 24309
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 5cde4ec430235cdbcf5445a27ce8a987defb0d77

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s01.hello_plugin_loaded | threshold | eq | true | true | bool | true |
| s01.undeclared_call_rejected | threshold | eq | true | true | bool | true |
| s01.undeclared_call_audited | threshold | eq | true | true | bool | true |
| s01.harness_test_exit_code | threshold | eq | 0 | 0 | exit code | true |
| s01.malformed_manifests_rejected | validity | eq | 5 | 5 | cases | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-25
- D-26
- the SDK facade (R-4)

## Fallback
Rework the facade shape in the SDK v0 plan. Nothing is built yet.

Fallback triggered: no

## Notes
