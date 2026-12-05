# 02-04 MONOREPO-SUMMARY

Built: 2026-12-05  
Commit: `331a95d` on `active-dev` (pushed)

## Built

- Specs: `idempotency.md`, `transaction-context-and-lifecycle.md`, `data-api.md`, `api-conventions.md`
- Schemas: `data-api.schema.json`, `api-conventions.schema.json`
- Lists: `error-codes.json` (42 codes), `event-catalog.json`
- Types: `types/data-api.d.ts`
- References: `src/ids.mjs`, `src/data-api/reference-store.mjs`, `src/idempotency/reference.mjs`, `src/api/conventions.mjs`
- Tests: ids, reference-store, idempotency, error-codes, api-conventions

## Checks

- contracts package tests: 222 pass
- lint / typecheck / brand:check / plan-ids:check pass
- `scripts/ci-local.sh`: biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN

## Changes to drafted code

- `src/idempotency/reference.mjs`: optional chaining for in-flight check (Biome)
- `src/data-api/reference-store.mjs`: `for` loop instead of `forEach` with returned assert (Biome)
- Removed `UNTESTED DRAFT` markers after tests passed

## Design notes for owner review

- Plugin cannot choose row ids (host assigns time-ordered uuid)
- `data.update` requires `expected_version`; host owns `version` / timestamps
- Filter/sort only on `id`, unique-key columns, and indexed columns
- Idempotency: 24h TTL; stale in-flight after 5 minutes; 5xx responses not stored for replay

## NOT RUN

- actionlint, zizmor, act, Docker/sweep preflight
- Node 24.15 floor binary (not installed; ran on available Node)
