# 02-03 MONOREPO-SUMMARY

Built: 2026-12-05  
Commit: `b99ca28` on `active-dev` (pushed)

## Built

- Golden vectors (byte-for-byte from spike `vectors.json`) + `SHA256SUMS` + Python reference
- `src/money/reference.mjs`, `schemas/money.schema.json`, `specs/money.md` (provisional)
- `test/money.test.mjs` — 78 tests green (61 vectors + invariants + wire schema)

## Checks

- `sha256sum -c SHA256SUMS` OK
- Python: `61 vectors checked, 0 mismatches`
- lint / typecheck / brand:check / plan-ids:check / npm test pass

## Vectors reported as wrong

(none)

## ISO 4217 exponent table

Not re-audited against a live ISO list this run; table taken as drafted. Owner should confirm before 1.0.

## Human spot-check gate

**not done** (spec remains provisional)

## NOT RUN

- actionlint, zizmor, act, Docker
