# Verdict: spike 08 Admin: one shared React under the strict content security policy

## Hypothesis
The admin shell and one tier 3 module load under the strict content security policy with no violation, React exists once on the page, every kit component renders without a violation, and the build adds no inline script besides the import map.

## Threshold
Check ids from `thresholds.json` (values are never restated here):

- `s08.csp_violations`
- `s08.react_instances`
- `s08.tier3_module_renders`
- `s08.kit_components_without_violation_ratio`
- `s08.inline_script_bodies_besides_import_map`
- `s08.control_violation_detected` (validity)
- `s08.control_bundled_react_instances` (validity)
- `s08.kit_components_loaded` (validity)
- `s08.shell_first_load_kb` (informational)
- `s08.tier3_module_kb` (informational)

## Method
1. A producer outside this lab loads the production admin build and one tier 3 module under the production policy in a headless browser, loads every kit component, and runs two controls: a page that deliberately breaks the policy, and a tier 3 module that bundles its own React.
2. When `EVIDENCE_DIR` is set, the producer writes `spike-08.json` in the format in [EVIDENCE.md](../EVIDENCE.md). This harness never drives a browser.
3. `run.mjs` validates the file, recomputes every locked metric from the raw rows (ratios and counts are never trusted from the producer), and writes `results.json`. A missing file is NOT_RUN with exit 2. A control that did not fire is INVALID_HARNESS.
4. The deliberate-violation control proves the harness can see securitypolicyviolation events. The bundled-React control proves two React copies are detectable when a module fails to mark React external.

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
| s08.csp_violations | threshold | eq | 0 | 0 | events | true |
| s08.react_instances | threshold | eq | 1 | 1 | instances | true |
| s08.tier3_module_renders | threshold | eq | true | true | bool | true |
| s08.kit_components_without_violation_ratio | threshold | eq | 1 | 1 | ratio | true |
| s08.inline_script_bodies_besides_import_map | threshold | eq | 0 | 0 | scripts | true |
| s08.control_violation_detected | validity | gte | 1 | 1 | events | true |
| s08.control_bundled_react_instances | validity | eq | 2 | 2 | instances | true |
| s08.kit_components_loaded | validity | gte | 10 | 11 | components | true |
| s08.shell_first_load_kb | informational | record | null | 2276.8 | KB | true |
| s08.tier3_module_kb | informational | record | null | 0.8 | KB | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-07
- D-26
- ADM-13
- HDR-02

## Fallback
If a kit component violates the policy, wrap or replace it and record which. If two React instances appear on the shell page, the shared import map is wrong and the tier 3 build must mark React external before any plugin module is accepted.

Fallback triggered: no

## Notes
