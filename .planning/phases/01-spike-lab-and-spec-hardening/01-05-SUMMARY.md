# Plan 01-05 summary

## Mechanical verdicts

| Folder | Mechanical verdict |
|---|---|
| spike-02-bundle-memory | FAIL (evidence; 512 MB container) |
| spike-03-app-rebuild | PASS |
| spike-04-drain-swap | FAIL (evidence; handles after swap = 1) |

## Checks

- Spike 02 tests: 7/7; run via `infra/node-container.sh 512m`
- Spike 03 tests: 12/12; CSP check exit 0; full run PASS
- Spike 04 tests: 15/15; full run FAIL with 23 swaps / 24000 requests / 100% target rate
- Verdict copies validated with `--require-ran`

## Changes to drafted code

1. `spike-02-bundle-memory/handles.test.mjs` — run handle tests with `concurrency: 1` and settle loop after dispose (process-global `getActiveResourcesInfo` raced under parallel files).
