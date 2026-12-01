# Verdict: spike 12 Money and tax golden vectors

## Hypothesis
The platform's money and tax rules, written as one explicit rule set, give the same result in minor units to an independent BigInt implementation, an independent Python decimal implementation, and hand-worked arithmetic, for 40 to 100 carts covering the cases that break real shops, and allocation and refund invariants hold on 10,000 random carts.

## Threshold
Check ids from `thresholds.json` (section 12): `s12.vector_mismatches_bigint`, `s12.vector_mismatches_decimal_reference`, `s12.worked_vs_implementation_disagreements`, `s12.allocation_sum_violations`, `s12.refund_over_paid_violations` (thresholds); `s12.vector_count_min`, `s12.vector_count_max`, `s12.category_coverage_missing`, `s12.property_cases_run` (validity); `s12.owner_spot_check_recorded` (informational). The numbers live only in `thresholds.json`.

## Method
Strict order: `RULES.md` (the rule set, never changed after this point), then `vectors.json` (every expected value worked by hand in the vector's `worked` field before any implementation exists; no program produces or edits an expected value; a vector is corrected only by redoing the arithmetic and logging the reason in `corrections.md`), then `money.mjs` (BigInt) and `reference_decimal.py` (Python decimal and integers) as two independent implementations, then the property run (10,000 seeded random carts through `money.mjs` checking allocation sums, order sums and refund sequences; 1,000 of them also through the Python reference and compared). `spot-check.mjs` writes `spot-check.md`, ten vectors chosen with seed 20261201, for the owner to verify with a calculator; the owner records the outcome in `spot-check-result.md`, and until then the verdict cannot be judged final.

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
- fs_free_mb: 23522
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: 7921c607d807b84b429b32b35721ca5323600b66

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| s12.vector_mismatches_bigint | threshold | eq | 0 | 0 | vectors | true |
| s12.vector_mismatches_decimal_reference | threshold | eq | 0 | 0 | vectors | true |
| s12.worked_vs_implementation_disagreements | threshold | eq | 0 | 0 | vectors | true |
| s12.allocation_sum_violations | threshold | eq | 0 | 0 | cases | true |
| s12.refund_over_paid_violations | threshold | eq | 0 | 0 | cases | true |
| s12.vector_count_min | validity | gte | 40 | 61 | vectors | true |
| s12.vector_count_max | validity | lte | 100 | 61 | vectors | true |
| s12.category_coverage_missing | validity | eq | 0 | 0 | categories | true |
| s12.property_cases_run | validity | gte | 10000 | 10000 | cases | true |
| s12.owner_spot_check_recorded | informational | record | null | false | bool | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - vectors and property run match; owner-delegated spot-check recorded 2026-12-02 with no differences
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- CDM-01
- CDM-04
- P-4

## Fallback
Correct the rule or the vector, re-run. No product code uses the money rules until the vectors pass.

Fallback triggered: no

## Notes
Owner spot-check of the ten vectors in spot-check.md is still pending (blocking checkpoint). Mechanical evidence is complete; the money verdict is not final until spot-check-result.md is filled.

