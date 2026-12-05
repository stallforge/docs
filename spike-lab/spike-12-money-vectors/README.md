<!-- UNTESTED DRAFT -->
# Money and tax golden vectors

## Hypothesis
The platform's money and tax rules, written as one explicit rule set, give the same result in minor units to an independent BigInt implementation, an independent Python decimal implementation, and hand-worked arithmetic, for 40 to 100 carts covering the cases that break real shops, and allocation and refund invariants hold on 10,000 random carts.

## Threshold
Check ids from `thresholds.json` (section 12): `s12.vector_mismatches_bigint`, `s12.vector_mismatches_decimal_reference`, `s12.worked_vs_implementation_disagreements`, `s12.allocation_sum_violations`, `s12.refund_over_paid_violations` (thresholds); `s12.vector_count_min`, `s12.vector_count_max`, `s12.category_coverage_missing`, `s12.property_cases_run` (validity); `s12.owner_spot_check_recorded` (informational). The numbers live only in `thresholds.json`.

## Method
Strict order: `RULES.md` (the rule set, never changed after this point), then `vectors.json` (every expected value worked by hand in the vector's `worked` field before any implementation exists; no program produces or edits an expected value; a vector is corrected only by redoing the arithmetic and logging the reason in `corrections.md`), then `money.mjs` (BigInt) and `reference_decimal.py` (Python decimal and integers) as two independent implementations, then the property run (10,000 seeded random carts through `money.mjs` checking allocation sums, order sums and refund sequences; 1,000 of them also through the Python reference and compared). `spot-check.mjs` writes `spot-check.md`, ten vectors chosen with seed 20261201, for the owner to verify with a calculator; the owner records the outcome in `spot-check-result.md`, and until then the verdict cannot be judged final.

## How to run
From the lab folder: `node spike-12-money-vectors/run.mjs` (add `--quick` for a smoke run that is never evidence), `python3 spike-12-money-vectors/reference_decimal.py --check spike-12-money-vectors/vectors.json`, and `node spike-12-money-vectors/spot-check.mjs`. Exit 0 means it ran, 2 means not run (no `python3`), 1 means a harness error.

## Fallback
Correct the rule or the vector, re-run. No product code uses the money rules until the vectors pass.