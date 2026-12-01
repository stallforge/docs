# Verdict: spike 18 Loopback transport: a core plugin contract suite through a structured-clone transport

## Hypothesis
The SDK can be async-only and serializable, so a core-plugin-style contract suite passes unchanged when every call, result and error is forced through a structured-clone round trip that rejects functions and non-plain objects.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `s18.suite_pass_ratio_loopback`
- `s18.non_plain_rejection_ratio`
- `s18.direct_vs_loopback_result_differences`
- `s18.suite_cases_total` (validity)
- `s18.rejection_cases_total` (validity)
- `s18.callback_apis_redesigned` (informational)

## Method
1. `core-stand-in/` is a catalog-like plugin ("notes"). `suite.mjs` holds 18 cases written once against an abstract sdk: own-table insert, get, list with a filter, update, delete, scope injection (the plugin never passes a tenant and still reads only its own rows), settings, number series, event emit and subscribe, a job registered by handler name, a logger call, error propagation as plain `{code, message}`, a conflict, and a pagination cursor round trip.
2. Two transports implement the same async interface (`../lib-sdk/`). `direct` passes values untouched. `loopback` checks every argument with `assertPlain`, copies it with `structuredClone`, calls the host, checks and copies the result, and turns thrown errors into plain `{code, message, details}` objects.
3. `run.mjs` runs the suite over both transports and compares each case with deep equality, then makes 16 adversarial calls (one per rejected kind) and counts how many the loopback transport rejects.
4. `s18.callback_apis_redesigned` is the number of SDK methods that took a callback and became handler-name registrations.
5. The verdict notes list every place the plain-data rule forced an SDK change, one line each.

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
| s18.suite_pass_ratio_loopback | threshold | eq | 1 | 1 | ratio | true |
| s18.non_plain_rejection_ratio | threshold | eq | 1 | 1 | ratio | true |
| s18.direct_vs_loopback_result_differences | threshold | eq | 0 | 0 | cases | true |
| s18.suite_cases_total | validity | gte | 15 | 18 | cases | true |
| s18.rejection_cases_total | validity | gte | 10 | 16 | cases | true |
| s18.callback_apis_redesigned | informational | record | null | 2 | apis | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-25
- D-37
- P-15

## Fallback
SDK areas that cannot pass plain data get a handle or chunked protocol in the SDK v0 plan.

Fallback triggered: no

## Notes

- Callbacks: events.on and jobs.register take a handler name that the plugin exports; functions are rejected.
- Dates: cross as ISO 8601 strings; a Date object is rejected.
- Binary: cross as base64 text; Buffer and typed arrays are rejected.
- Streams and iterators: not offered; data.list returns a page and a cursor string.
- Errors: cross as a plain object with code, message and details; Error instances are not kept.
- Optional values: undefined is rejected; omit the field or send null.
- Network: network.fetch returns status, headers and the body as text.
- Money: amounts cross as strings; numbers are only for counts and sequences.
