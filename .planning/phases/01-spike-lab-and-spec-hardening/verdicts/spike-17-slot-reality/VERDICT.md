# Verdict: spike 17 Slot reality check: throwaway Stripe-style payment plugin from the SDK docs only

## Hypothesis
A payment plugin of Stripe-like shape (requires-action redirects, asynchronous capture, webhooks arriving before the browser returns, partial refunds, disputes) can be written using only the SDK documentation, with zero private database paths. The list of SDK changes it forces is the main output.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `s17.private_db_access_paths`
- `s17.scenario_pass_ratio`
- `s17.forced_changes_documented`
- `s17.scenarios_total` (validity)
- `s17.plugin_imports_only_sdk` (validity)
- `s17.forced_changes_count` (informational)

## Method
Strictly in this order:

1. `SDK-DOCS.md` (two pages at most) describes only the public surface the stand-in SDK really offers, plus the payment slot contract.
2. `FAKEPAY-API.md` and `fake-pay/server.mjs`: a small Stripe-style HTTP server with idempotent intents, automatic and manual capture, a three-step redirect token, partial refunds with a cumulative cap, and signed webhooks that can be queued before the browser return or twice.
3. `plugin-fake-pay/` is written from those two documents only. A missing detail is a finding, not something to look up in the facade or loader source.
4. Every gap becomes a row in `forced-changes.md` (id, area, what was missing, what the plugin needed, proposed change, severity).
5. `scenarios.mjs` runs at least nine scenarios through the loopback transport against the fake provider: automatic capture, manual capture later, redirect then completion, declined card, webhook before browser return, duplicate webhook, two partial refunds to the cap, over-refund rejected, dispute recorded (plus idempotent session creation and a tampered webhook).
6. `scan-imports.mjs` scans `plugin-fake-pay/` and fails on any import other than the SDK entry point, `node:sqlite`, the PostgreSQL driver, `node:fs`, `node:child_process`, `process.env` or a raw SQL string. A deliberately bad copy must fail the scan (see `scan-imports.test.mjs`).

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
- git_commit: 211c5e727a74c32020bb3d1857aec2996e2d8483

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s17.private_db_access_paths | threshold | eq | 0 | 0 | paths | true |
| s17.scenario_pass_ratio | threshold | eq | 1 | 1 | ratio | true |
| s17.forced_changes_documented | threshold | eq | true | true | bool | true |
| s17.scenarios_total | validity | gte | 9 | 11 | scenarios | true |
| s17.plugin_imports_only_sdk | validity | eq | true | true | bool | true |
| s17.forced_changes_count | informational | record | null | 8 | changes | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - zero private DB paths and all scenarios passed with forced changes documented
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-25
- PLG-06
- P-1

## Fallback
Fold every forced change into the SDK v0 plan. A private database path is the only true failure.

Fallback triggered: no

## Notes
