# Plan 02-03 summary

**Status:** complete  
**Date:** 2026-12-02  
**Repository:** `/home/mrjarvis698/contracts` on `active-dev`

## What was built

- `vectors/money-vectors.json` and `vectors/reference_decimal.py` — byte-for-byte copies (SHA-256 verified)
- `vectors/SHA256SUMS`
- `src/money/reference.mjs` — BigInt reference calculator
- `schemas/money.schema.json`
- `specs/money.md` — **Status: provisional**; human spot-check gate not done
- `test/money.test.mjs` — 61 vectors, invariants, negatives, Python cross-check

## Hash check

```
money-vectors.json: OK
reference_decimal.py: OK
```

## Red-then-green

- First failure: `ERR_MODULE_NOT_FOUND` for `src/money/reference.mjs`
- Module also required `schemas/money.schema.json` at import time; schema and spec were written so the test file can load (Task 2 files landed with Task 1 implementation)
- Vector v01 + SHA-256 tests: green
- Python: `61 vectors checked, 0 mismatches`

## Verification

- lint, typecheck, brand:check, plan-ids:check, `npm test` — **173 pass** (Node 26.13.0)
- Human spot-check of vectors: **not done**
- Vectors reported as wrong: *(none)*

## ISO 4217 exponent table

- Source compared: CardTools ISO 4217 minor-units list (https://cardtools.dev/tools/currency-minor-units/) and cross-checked common codes against Mastercard ISO currency table; checked on **2026-12-02**
- Special cases in the table match: zero-decimal set including JPY/CLP/KRW/…; three-decimal set BHD/IQD/JOD/KWD/LYD/OMR/TND; USD/EUR/GBP = 2
- Corrections applied: **none**

## Changes to drafted code

- `src/money/reference.mjs`: BigInt cap written without a ternary (Biome `useMathMinMax` / BigInt-safe)
- `test/money.test.mjs`: no assignment-in-expression; `forEach` assert replaced with a `for` loop

## Commits

- `9e082e0` feat: add provisional money vectors and reference calculator
- (tip) style: satisfy biome rules in money reference and tests
