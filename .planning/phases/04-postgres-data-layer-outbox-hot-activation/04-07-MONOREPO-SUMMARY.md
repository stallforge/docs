# 04-07 MONOREPO-SUMMARY

Built: 2026-12-05  
Branch: `active-dev` only. Paths: `packages/runtime` (idempotency, numbers, public limits). No npm publish. Unrelated dirty files left unstaged.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| 04-05 interfaces (`runScoped`, `normalizeScope`, pg harness, `grantRuntimeRole`, `check:scope`) | match |
| 04-06 `createHostAreas` `areas` option for numbers area | match |
| Workspace contracts (`formatNumber`, `createReferenceNumbers`, idempotency reference) | match |
| `PG_PLUGIN_BUNDLE` + `PG_TEST_URL` for PostgreSQL 18 | match (Docker `sft-pg18-mono` on `127.0.0.1:55432`) |

## Built

- Migration `0090_idempotency_numbers` (idempotency keys, inbound events, number series, issued numbers)
- PostgreSQL `0090_number_immutability` trigger (issued rows never deleted; only void updates)
- `createIdempotency` table store behind the route-layer hook; `createInboundEvents` once-claim
- `createNumbers` / `createNumbersArea` with in-transaction allocate, gapless concurrency, formatted `number` / seq `value`
- `createPublicLimiter` / `createClientIpResolver`; layer checks public non-health routes before body read; `defineRoute` accepts frozen `rateLimit`
- Docs: `docs/idempotency-numbers-limits.md`

## Commits (signed, DCO)

| SHA | Message |
|---|---|
| `ab80b3a` | feat(idempotency): add the table store behind the route layer hook |
| `96c1f58` | feat(idempotency): cover concurrency, expiry, scope and inbound claim |
| `ac7cf45` | feat(numbers): add in-transaction series with immutable issued rows |
| `22e8586` | feat(http): add the public route rate limit and client address resolver |

Head before: `d426400`. Pushed `active-dev` through `22e8586`.

## Changes to drafted / polyrepo reference

- Kept polyrepo field names: `number` is the formatted string, `value` is the sequence; void matches on formatted
- Series name/prefix regexes match contracts (`SERIES_NAME` / contracts PREFIX), not the longer draft patterns
- Added `types/numbers-shim.d.ts` path mapping for typecheck
- Commit subjects shortened for commitlint (72-char header)
- Lint: unused imports / unused `withClock` parameter cleaned in adapted tests
- Gaps (crash window between handler commit and complete; inbound claim for host/core until an SDK area; series must be defined before allocate; plugin allocate is its own transaction) documented in `docs/idempotency-numbers-limits.md` without plan/decision ids

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| Focused idempotency + numbers + public-limit suites (with PG 18) | 26 pass, 0 fail | 26 pass, 0 fail |
| Full `npm run check:all` with PG 18 | 634 pass, 0 fail, 1 skipped | — |
| lint / typecheck / brand / plan-ids / deps / routes / boundaries / scope / sqlite-api | pass | — |

## NOT RUN

- `PG_TEST_POOLED_URL` / PgBouncer concurrent migration case (variable unset) — skipped when present in broader suite
- Full `npm test` / `check:all` under Node 24.15 (affected suites only)
- `scripts/ci-local.sh` / full `act` gate
- PostgreSQL 16 / 19 (nightly only per override)
- npm publish / tag (forbidden)
- Assemble / worker wiring of idempotency purge, inbound purge, series `define` by admin/core (later plans)

## Facts for the reader

| Item | Value |
|---|---|
| Head before | `d426400` |
| Last SHA | `22e8586` |
| Next | 04-08 |
